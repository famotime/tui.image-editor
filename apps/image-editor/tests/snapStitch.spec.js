import { fabric } from 'fabric';
import ImageEditor from '@/imageEditor';
import Graphics from '@/graphics';
import commandFactory from '@/factory/command';
import arrangeLayersCommand from '@/command/arrangeLayers';
import loadImageCommand from '@/command/loadImage';
import {
  collectSnapTargets,
  computeSnapAdjustment,
  getObjectSnapBounds,
} from '@/helper/snapGuideHelper';
import { computeAlignDeltas, computeStitchLayout } from '@/helper/stitchHelper';

describe('Smart Snapping & Quick Stitching Engine (Phase 3)', () => {
  beforeAll(() => {
    commandFactory.register(arrangeLayersCommand);
    commandFactory.register(loadImageCommand);
  });

  describe('SnapGuideHelper & SnapGuideController', () => {
    let hostEl, graphics, canvas;

    beforeEach(() => {
      hostEl = document.createElement('div');
      const canvasEl = document.createElement('canvas');
      hostEl.appendChild(canvasEl);
      graphics = new Graphics(canvasEl);
      canvas = graphics.getCanvas();
      graphics.setArtboardDimension({ width: 500, height: 400 });
    });

    afterEach(() => {
      graphics.destroy();
    });

    it('collects artboard and sibling layer targets and snaps moving object within threshold', () => {
      const img1 = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        width: 200,
        height: 150,
      });
      const img2 = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 203,
        top: 2,
        width: 180,
        height: 150,
      });
      canvas.add(img1, img2);

      const targets = collectSnapTargets(canvas, img2, { width: 500, height: 400 });
      const bounds = getObjectSnapBounds(img2);
      const { dx, dy, guides } = computeSnapAdjustment(bounds, targets, 5);

      // Snaps img2 left (203) -> img1 right (200) and img2 top (2) -> 0
      expect(dx).toBeCloseTo(-3, 1);
      expect(dy).toBeCloseTo(-2, 1);
      expect(guides.length).toBe(2);
    });

    it('snaps on canvas object:moving and bypasses snapping when Alt key is held or disabled', () => {
      const img1 = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        width: 100,
        height: 100,
      });
      const img2 = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 103,
        top: 50,
        width: 100,
        height: 100,
      });
      canvas.add(img1, img2);

      // Active snap
      canvas.fire('object:moving', { target: img2, e: { altKey: false } });
      expect(img2.left).toBeCloseTo(100, 1);

      // Bypass with Alt key
      img2.set({ left: 103 });
      canvas.fire('object:moving', { target: img2, e: { altKey: true } });
      expect(img2.left).toBe(103);

      // Bypass when disabled
      graphics.setSnapEnabled(false);
      expect(graphics.isSnapEnabled()).toBe(false);
      canvas.fire('object:moving', { target: img2, e: { altKey: false } });
      expect(img2.left).toBe(103);
    });
  });

  describe('StitchHelper Pure Layout & Align Algorithms', () => {
    it('computes horizontal and vertical stitch layouts with gap and height/width normalization', () => {
      const a = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        width: 200,
        height: 100,
      });
      const b = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        width: 400,
        height: 200,
      });

      const hLayout = computeStitchLayout([a, b], {
        direction: 'horizontal',
        gap: 10,
        normalize: 'matchFirst',
      });
      // b scaled by 0.5 to match a's height 100 -> b width becomes 200
      expect(hLayout.artboardWidth).toBe(410);
      expect(hLayout.artboardHeight).toBe(100);
      expect(hLayout.placements[0]).toMatchObject({ targetLeft: 0, targetTop: 0, scaleX: 1 });
      expect(hLayout.placements[1]).toMatchObject({ targetLeft: 210, targetTop: 0, scaleX: 0.5 });

      const vLayout = computeStitchLayout([a, b], {
        direction: 'vertical',
        gap: 20,
        normalize: 'matchMin',
      });
      // b scaled by 0.5 to match a's width 200 -> b height becomes 100
      expect(vLayout.artboardWidth).toBe(200);
      expect(vLayout.artboardHeight).toBe(220);
      expect(vLayout.placements[1]).toMatchObject({ targetLeft: 0, targetTop: 120, scaleY: 0.5 });
    });

    it('computes alignment relative to artboard for single object and horizontal distribution for 3+ objects', () => {
      const r1 = new fabric.Rect({ originX: 'left', originY: 'top', left: 0, top: 0, width: 40, height: 40, strokeWidth: 0 });
      const r2 = new fabric.Rect({ originX: 'left', originY: 'top', left: 80, top: 0, width: 40, height: 40, strokeWidth: 0 });
      const r3 = new fabric.Rect({ originX: 'left', originY: 'top', left: 260, top: 0, width: 40, height: 40, strokeWidth: 0 });

      const singleCenter = computeAlignDeltas([r1], 'centerX', { width: 200, height: 200 });
      expect(singleCenter[0].dx).toBeCloseTo(80, 1);

      const dist = computeAlignDeltas([r1, r2, r3], 'distributeH', { width: 400, height: 200 });
      // Total span 0..300 = 300; sumWidths = 120; equal gap = 90 -> r2 moves from 80 to 130 (+50)
      expect(dist[1].dx).toBeCloseTo(50, 1);
    });
  });

  describe('ImageEditor.stitchLayers() & alignLayers() Undo/Redo', () => {
    it('stitches two images side-by-side keeping independent layers and restores on undo', async () => {
      const editorEl = document.createElement('div');
      const editor = new ImageEditor(editorEl, { cssMaxWidth: 1000, cssMaxHeight: 800 });
      const canvas = editor._graphics.getCanvas();

      const img1 = new fabric.Image(null, { width: 300, height: 200 });
      const img2 = new fabric.Image(null, { width: 400, height: 400 });
      await editor.loadImageFromURL(img1, 'left.png');
      canvas.add(img2);
      editor._graphics.createObjectProperties(img2);

      await editor.stitchLayers({ direction: 'horizontal', gap: 0, normalize: 'matchFirst' });

      expect(editor.getArtboard()).toMatchObject({ width: 500, height: 200 });
      expect(img2.scaleX).toBeCloseTo(0.5, 4);
      // Both remain separate selectable objects on canvas
      expect(canvas.getObjects()).toHaveLength(2);
      expect(img1.selectable).toBe(true);
      expect(img2.selectable).toBe(true);

      await editor.undo();
      expect(editor.getArtboard()).toMatchObject({ width: 300, height: 200 });
      expect(img2.scaleX).toBe(1);

      await editor.redo();
      expect(editor.getArtboard()).toMatchObject({ width: 500, height: 200 });
      expect(img2.scaleX).toBeCloseTo(0.5, 4);

      editor.destroy();
    });
  });
});
