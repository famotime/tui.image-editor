import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Invoker from '@/invoker';
import commandFactory from '@/factory/command';
import loadImageCommand from '@/command/loadImage';
import updateArtboardCommand from '@/command/updateArtboard';
import { componentNames, commandNames as commands } from '@/consts';
import {
  calcLayersBoundingBox,
  isObjectOverflowingArtboard,
  applyArtboardBackground,
} from '@/helper/artboardClipHelper';

describe('Artboard Decoupling & Overflow Helper (Phase 1)', () => {
  let graphics, invoker, canvas;

  beforeAll(() => {
    commandFactory.register(loadImageCommand);
    commandFactory.register(updateArtboardCommand);
  });

  beforeEach(() => {
    graphics = new Graphics(document.createElement('div'));
    invoker = new Invoker();
    canvas = graphics.getCanvas();
  });

  afterEach(() => {
    graphics.destroy();
  });

  it('loads initial image as an equal selectable layer without setting canvas.backgroundImage', async () => {
    const img = new fabric.Image(null, { width: 400, height: 300 });
    await invoker.execute(commandFactory.create(commands.LOAD_IMAGE, graphics, 'photo.png', img));

    expect(canvas.backgroundImage).toBeNull();
    expect(graphics.canvasImage).toBeNull();
    expect(canvas.getObjects()).toContain(img);
    expect(img.selectable).toBe(true);
    expect(img.evented).toBe(true);
    expect(img.layerName).toBe('photo.png');
    expect(graphics.getArtboard()).toEqual({
      width: 400,
      height: 300,
      background: 'transparent',
    });
    expect(graphics.getCanvasSize()).toEqual({ width: 400, height: 300 });
  });

  it('scales artboard and image layers proportionally in Resize component and restores on cancel', async () => {
    const img = new fabric.Image(null, { width: 300, height: 200 });
    await invoker.execute(commandFactory.create(commands.LOAD_IMAGE, graphics, 'first.png', img));

    const resizeComp = graphics.getComponent(componentNames.RESIZE);
    resizeComp.start();
    resizeComp._onZoneModified({ width: 600, height: 200 });

    expect(graphics.getArtboard()).toMatchObject({ width: 600, height: 200 });
    expect(img.scaleX).toBeCloseTo(2);
    expect(img.scaleY).toBeCloseTo(1);

    // Cancel without applying restores both artboard and layer scale
    resizeComp.end();
    expect(graphics.getArtboard()).toMatchObject({ width: 300, height: 200 });
    expect(img.scaleX).toBeCloseTo(1);
    expect(img.scaleY).toBeCloseTo(1);
  });

  it('executes updateArtboard dimension, background, and fitToLayers with full undo/redo', async () => {
    const img1 = new fabric.Image(null, {
      width: 200,
      height: 150,
      originX: 'left',
      originY: 'top',
      left: 50,
      top: 40,
    });
    const img2 = new fabric.Image(null, {
      width: 200,
      height: 150,
      originX: 'left',
      originY: 'top',
      left: 250,
      top: 40,
    });
    graphics.setArtboardDimension({ width: 300, height: 200 });
    canvas.add(img1, img2);

    // 1. Fit artboard to layers (union bbox: left=50, top=40, width=400, height=150)
    await invoker.execute(
      commandFactory.create(commands.UPDATE_ARTBOARD, graphics, 'fitToLayers')
    );

    expect(graphics.getArtboard()).toMatchObject({ width: 400, height: 150 });
    expect(img1.left).toBe(0);
    expect(img1.top).toBe(0);
    expect(img2.left).toBe(200);
    expect(img2.top).toBe(0);

    // Undo fitToLayers
    await invoker.undo();
    expect(graphics.getArtboard()).toMatchObject({ width: 300, height: 200 });
    expect(img1.left).toBe(50);
    expect(img1.top).toBe(40);
    expect(img2.left).toBe(250);

    // 2. Background color update and undo
    await invoker.execute(
      commandFactory.create(commands.UPDATE_ARTBOARD, graphics, 'background', {
        background: '#ffffff',
      })
    );
    expect(graphics.getArtboard().background).toBe('#ffffff');
    expect(canvas.backgroundColor).toBe('#ffffff');

    await invoker.undo();
    expect(graphics.getArtboard().background).toBe('transparent');
    expect(canvas.backgroundColor).toBe('');
  });

  it('detects layer bounding box and artboard overflow accurately', () => {
    const rect = new fabric.Rect({
      originX: 'left',
      originY: 'top',
      left: 250,
      top: 10,
      width: 100,
      height: 80,
    });
    canvas.add(rect);

    const bbox = calcLayersBoundingBox(canvas);
    expect(bbox.left).toBeCloseTo(250, 1);
    expect(bbox.top).toBeCloseTo(10, 1);
    expect(bbox.width).toBeGreaterThanOrEqual(100);
    expect(bbox.height).toBeGreaterThanOrEqual(80);

    expect(isObjectOverflowingArtboard(rect, { width: 300, height: 200 })).toBe(true);
    expect(isObjectOverflowingArtboard(rect, { width: 400, height: 200 })).toBe(false);

    applyArtboardBackground(canvas, 'transparent');
    expect(canvas.backgroundColor).toBe('');
    applyArtboardBackground(canvas, '#123456');
    expect(canvas.backgroundColor).toBe('#123456');
  });
});
