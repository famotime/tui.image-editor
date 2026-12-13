import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Invoker from '@/invoker';
import ImageEditor from '@/imageEditor';
import commandFactory from '@/factory/command';
import cropImageObjectCommand from '@/command/cropImageObject';
import updateArtboardCommand from '@/command/updateArtboard';
import loadImageCommand from '@/command/loadImage';
import { commandNames as commands } from '@/consts';
import {
  applyEdgeCropState,
  computeEdgeCropState,
  getImageNaturalSize,
  ImageCropEditSession,
  installImageEdgeCropControls,
} from '@/helper/imageCropHelper';

describe('Non-Destructive Image Cropping & Content Panning (Phase 2)', () => {
  let hostEl, graphics, invoker, canvas;

  beforeAll(() => {
    commandFactory.register(cropImageObjectCommand);
    commandFactory.register(updateArtboardCommand);
    commandFactory.register(loadImageCommand);
  });

  beforeEach(() => {
    hostEl = document.createElement('div');
    const canvasEl = document.createElement('canvas');
    hostEl.appendChild(canvasEl);
    graphics = new Graphics(canvasEl);
    invoker = new Invoker();
    canvas = graphics.getCanvas();
  });

  afterEach(() => {
    graphics.destroy();
  });

  describe('computeEdgeCropState & applyEdgeCropState', () => {
    it('crops and restores right/left/top/bottom edges without stretching scaleX/scaleY', () => {
      const img = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 100,
        top: 50,
        width: 200,
        height: 120,
        scaleX: 1,
        scaleY: 1,
      });
      img.__naturalWidth = 200;
      img.__naturalHeight = 120;

      // Drag right edge inward by 40px
      const mrState = computeEdgeCropState(img, 'mr', -40, 0);
      applyEdgeCropState(img, mrState);
      expect(img.width).toBe(160);
      expect(img.cropX).toBe(0);
      expect(img.left).toBeCloseTo(100, 1);
      expect(img.scaleX).toBe(1);

      // Drag left edge inward by 30px (right edge stays at 100 + 160 = 260)
      const mlState = computeEdgeCropState(img, 'ml', 30, 0);
      applyEdgeCropState(img, mlState);
      expect(img.cropX).toBe(30);
      expect(img.width).toBe(130);
      expect(img.left).toBeCloseTo(130, 1);

      // Expand left edge back outward by 50px -> clamps to cropX = 0
      const expandMlState = computeEdgeCropState(img, 'ml', -50, 0);
      applyEdgeCropState(img, expandMlState);
      expect(expandMlState.cropX).toBe(0);
      expect(expandMlState.width).toBe(160);

      // Drag top edge inward by 20px
      const mtState = computeEdgeCropState(img, 'mt', 0, 20);
      applyEdgeCropState(img, mtState);
      expect(img.cropY).toBe(20);
      expect(img.height).toBe(100);
      expect(img.top).toBeCloseTo(70, 1);
    });

    it('preserves opposite edge anchor when originX/originY is center', () => {
      const img = new fabric.Image(null, {
        originX: 'center',
        originY: 'center',
        left: 200,
        top: 150,
        width: 200,
        height: 100,
        scaleX: 2,
        scaleY: 2,
      });
      img.__naturalWidth = 200;
      img.__naturalHeight = 100;

      // Visual box is left=0..400, top=50..250. Drag mr inward by 100 canvas px (= 50 src px)
      const rightBefore = img.getPointByOrigin('left', 'top');
      const next = computeEdgeCropState(img, 'mr', -100, 0);
      applyEdgeCropState(img, next);

      expect(img.width).toBe(150);
      expect(img.scaleX).toBe(2);
      const topLeftAfter = img.getPointByOrigin('left', 'top');
      expect(topLeftAfter.x).toBeCloseTo(rightBefore.x, 1);
      expect(topLeftAfter.y).toBeCloseTo(rightBefore.y, 1);
    });
  });

  describe('installImageEdgeCropControls & Command Undo/Redo', () => {
    it('installs cropEdge controls on image objects only and executes undoable crop command', async () => {
      const img = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 20,
        top: 20,
        width: 160,
        height: 100,
      });
      img.__naturalWidth = 160;
      img.__naturalHeight = 100;
      canvas.add(img);
      graphics.createObjectProperties(img);

      expect(img.__edgeCropControlsInstalled).toBe(true);
      expect(img.controls.ml.actionName).toBe('cropEdge');
      expect(img.controls.mr.actionName).toBe('cropEdge');
      expect(img.controls.mt.actionName).toBe('cropEdge');
      expect(img.controls.mb.actionName).toBe('cropEdge');

      const nextCrop = {
        cropX: 20,
        cropY: 10,
        width: 100,
        height: 80,
        left: 40,
        top: 30,
        scaleX: 1,
        scaleY: 1,
      };
      await invoker.execute(
        commandFactory.create(commands.CROP_IMAGE_OBJECT, graphics, img.id, nextCrop)
      );

      expect(img.cropX).toBe(20);
      expect(img.cropY).toBe(10);
      expect(img.width).toBe(100);
      expect(img.height).toBe(80);
      expect(getImageNaturalSize(img)).toEqual({ width: 160, height: 100 });

      await invoker.undo();
      expect(img.cropX).toBe(0);
      expect(img.cropY).toBe(0);
      expect(img.width).toBe(160);
      expect(img.height).toBe(100);
      expect(img.left).toBe(20);
    });
  });

  describe('ImageCropEditSession (Double-click Pan & Window Resize)', () => {
    it('pans content inside crop window and commits/cancels cleanly', async () => {
      const img = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 50,
        top: 50,
        width: 100,
        height: 80,
        cropX: 40,
        cropY: 20,
      });
      img.__naturalWidth = 200;
      img.__naturalHeight = 160;
      canvas.add(img);
      graphics.createObjectProperties(img);

      const committed = jest.fn((target, finalState, prevState) =>
        invoker.execute(
          commandFactory.create(commands.CROP_IMAGE_OBJECT, graphics, target.id, finalState, prevState)
        )
      );
      const session = new ImageCropEditSession(graphics, committed);

      expect(session.enter(img)).toBe(true);
      expect(session.isActive()).toBe(true);

      // Pan underlying content right by 20px -> visible window sees 20px leftwards (cropX: 40 -> 20)
      session.panContent(20, 10);
      expect(img.cropX).toBe(20);
      expect(img.cropY).toBe(10);

      // Resize window
      session.resizeCropWindow({ width: 120, height: 90 });
      expect(img.width).toBe(120);
      expect(img.height).toBe(90);

      await session.commit();
      expect(session.isActive()).toBe(false);
      expect(committed).toHaveBeenCalledTimes(1);
      expect(img.cropX).toBe(20);
      expect(img.width).toBe(120);

      // Undo restores pre-session state
      await invoker.undo();
      expect(img.cropX).toBe(40);
      expect(img.cropY).toBe(20);
      expect(img.width).toBe(100);
      expect(img.height).toBe(80);

      // Cancel test
      session.enter(img);
      session.panContent(-15, -5);
      expect(img.cropX).toBe(55);
      session.cancel();
      expect(img.cropX).toBe(40);
      expect(img.cropY).toBe(20);

      session.destroy();
    });
  });

  describe('Artboard Crop via ImageEditor.crop()', () => {
    it('crops decoupled artboard without flattening separate layers', async () => {
      const editorEl = document.createElement('div');
      const editor = new ImageEditor(editorEl, { cssMaxWidth: 800, cssMaxHeight: 600 });
      const img1 = new fabric.Image(null, { width: 300, height: 200 });
      await editor.loadImageFromURL(img1, 'base.png');
      const rect = new fabric.Rect({
        originX: 'left',
        originY: 'top',
        left: 100,
        top: 80,
        width: 50,
        height: 50,
      });
      editor._graphics.getCanvas().add(rect);

      await editor.crop({ left: 50, top: 40, width: 200, height: 120 });

      expect(editor.getArtboard()).toMatchObject({ width: 200, height: 120 });
      // Both layers remain intact and shifted by (-50, -40)
      expect(editor._graphics.getCanvas().getObjects()).toContain(img1);
      expect(editor._graphics.getCanvas().getObjects()).toContain(rect);
      expect(rect.left).toBe(50);
      expect(rect.top).toBe(40);

      await editor.undo();
      expect(editor.getArtboard()).toMatchObject({ width: 300, height: 200 });
      expect(rect.left).toBe(100);
      expect(rect.top).toBe(80);

      editor.destroy();
    });
  });
});
