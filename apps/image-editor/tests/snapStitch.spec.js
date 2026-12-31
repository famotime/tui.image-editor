import { fabric } from 'fabric';
import ImageEditor from '@/imageEditor';
import Graphics from '@/graphics';
import commandFactory from '@/factory/command';
import arrangeLayersCommand from '@/command/arrangeLayers';
import loadImageCommand from '@/command/loadImage';
import { FEATURE_FLAGS } from '@/featureFlags/featureFlags';
import zhCN from '@/ui/locale/zh_CN';
import {
  collectSnapTargets,
  computeSnapAdjustment,
  getObjectSnapBounds,
} from '@/helper/snapGuideHelper';
import {
  computeAlignDeltas,
  computeStitchLayout,
  getStitchableImageLayers,
} from '@/helper/stitchHelper';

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
    it('stitches images in layer-panel top-to-bottom order, keeps selection, and restores on undo', async () => {
      const editorEl = document.createElement('div');
      const editor = new ImageEditor(editorEl, { cssMaxWidth: 1000, cssMaxHeight: 800 });
      const canvas = editor._graphics.getCanvas();

      // img1 is at z-index 0 (bottom in layer panel), img2 is at z-index 1 (top in layer panel)
      const img1 = new fabric.Image(null, { width: 300, height: 200 });
      const img2 = new fabric.Image(null, { width: 400, height: 400 });
      await editor.loadImageFromURL(img1, 'bottom.png');
      canvas.add(img2);
      editor._graphics.createObjectProperties(img2);

      // Panel visual order puts top layer (img2: 400x400) first, so matchFirst scales img1 by 2x -> 600x400
      await editor.stitchLayers({ direction: 'horizontal', gap: 0, normalize: 'matchFirst' });

      expect(editor.getArtboard()).toMatchObject({ width: 1000, height: 400 });
      expect(img2.scaleX).toBeCloseTo(1, 4);
      expect(img1.scaleX).toBeCloseTo(2, 4);

      // Selection is preserved across both stitched layers
      const active = canvas.getActiveObject();
      expect(active).not.toBeNull();
      expect(active.type).toBe('activeSelection');
      expect(active.getObjects()).toEqual(expect.arrayContaining([img1, img2]));

      // Release ActiveSelection to inspect world-space bounding boxes of each layer
      canvas.discardActiveObject();
      expect(getObjectSnapBounds(img2).left).toBeCloseTo(0, 1);
      expect(getObjectSnapBounds(img1).left).toBeCloseTo(400, 1);

      // Both remain separate selectable objects on canvas
      expect(canvas.getObjects()).toHaveLength(2);
      expect(img1.selectable).toBe(true);
      expect(img2.selectable).toBe(true);

      await editor.undo();
      expect(editor.getArtboard()).toMatchObject({ width: 300, height: 200 });
      expect(img1.scaleX).toBe(1);

      await editor.redo();
      expect(editor.getArtboard()).toMatchObject({ width: 1000, height: 400 });
      expect(img1.scaleX).toBeCloseTo(2, 4);

      editor.destroy();
    });
  });

  describe('Left Toolbar Stitch Menu & Layer Panel Selection Sync', () => {
    let originalMenus;
    let originalPanels;
    let editorEl;
    let editor;

    beforeEach(() => {
      originalMenus = { ...FEATURE_FLAGS.menus };
      originalPanels = { ...FEATURE_FLAGS.panels };
      FEATURE_FLAGS.menus.stitch = true;
      FEATURE_FLAGS.panels.layer = true;
      window.localStorage.clear();

      editorEl = document.createElement('div');
      document.body.appendChild(editorEl);
      editor = new ImageEditor(editorEl, {
        includeUI: {
          menu: ['resize', 'crop', 'flip', 'rotate', 'stitch', 'shape'],
          locale: zhCN,
          uiSize: { width: '1200px', height: '800px' },
          persistence: { enable: true, storageKey: 'test_stitch_ui_state' },
        },
        cssMaxWidth: 1000,
        cssMaxHeight: 800,
      });
      editor.ui.activeMenuEvent();
    });

    afterEach(() => {
      if (editor) {
        editor.destroy();
        editor = null;
      }
      if (editorEl && editorEl.parentNode) {
        editorEl.parentNode.removeChild(editorEl);
      }
      Object.assign(FEATURE_FLAGS.menus, originalMenus);
      Object.assign(FEATURE_FLAGS.panels, originalPanels);
      window.localStorage.clear();
    });

    it('auto-selects all visible unlocked images on entering stitch and highlights them in layer panel', async () => {
      const canvas = editor._graphics.getCanvas();
      const img1 = new fabric.Image(null, { width: 200, height: 100 });
      const img2 = new fabric.Image(null, { width: 200, height: 100 });
      const hiddenImg = new fabric.Image(null, { width: 200, height: 100, visible: false });
      const lockedImg = new fabric.Image(null, { width: 200, height: 100, selectable: false });
      const rect = new fabric.Rect({ width: 80, height: 80 });

      await editor.loadImageFromURL(img1, 'base.png');
      [img2, hiddenImg, lockedImg, rect].forEach((obj) => {
        canvas.add(obj);
        editor._graphics.createObjectProperties(obj);
      });
      canvas.discardActiveObject();
      editor.ui.layer.refresh();

      expect(getStitchableImageLayers(canvas)).toEqual([img2, img1]);

      // Click left toolbar stitch button
      editorEl.querySelector('.tie-btn-stitch').click();

      const active = canvas.getActiveObject();
      expect(active).not.toBeNull();
      expect(active.type).toBe('activeSelection');
      expect(active.getObjects()).toEqual(expect.arrayContaining([img1, img2]));
      expect(active.getObjects()).not.toContain(hiddenImg);
      expect(active.getObjects()).not.toContain(lockedImg);
      expect(active.getObjects()).not.toContain(rect);

      // Layer panel highlights only the two selected image layers
      const activeLayerIds = Array.from(
        editorEl.querySelectorAll('.tie-layer-item.active')
      ).map((el) => el.getAttribute('data-id'));
      expect(activeLayerIds).toHaveLength(2);
      expect(activeLayerIds).toEqual(expect.arrayContaining([String(img1.id), String(img2.id)]));

      // Scope badge reflects selected count and stitch buttons are enabled
      expect(editorEl.querySelector('.tie-stitch-scope-badge').textContent).toBe('已选 2 个图层');
      expect(
        editorEl.querySelector('[data-stitch="horizontal"]').getAttribute('aria-disabled')
      ).toBe('false');
    });

    it('preserves existing multi-image selection when entering stitch and stays on stitch after stitching', async () => {
      const canvas = editor._graphics.getCanvas();
      const img1 = new fabric.Image(null, { width: 100, height: 100 });
      const img2 = new fabric.Image(null, { width: 120, height: 100 });
      const img3 = new fabric.Image(null, { width: 140, height: 100 });
      await editor.loadImageFromURL(img1, 'one.png');
      [img2, img3].forEach((obj) => {
        canvas.add(obj);
        editor._graphics.createObjectProperties(obj);
      });

      // Pre-select only img1 & img2
      canvas.setActiveObject(new fabric.ActiveSelection([img1, img2], { canvas }));
      editor.ui.layer.refresh();

      editorEl.querySelector('.tie-btn-stitch').click();

      const activeBefore = canvas.getActiveObject();
      expect(activeBefore.type).toBe('activeSelection');
      expect(activeBefore.getObjects()).toHaveLength(2);
      expect(activeBefore.getObjects()).not.toContain(img3);

      // Click horizontal stitch button in top submenu
      editorEl.querySelector('.tie-stitch-submenu [data-stitch="horizontal"]').click();
      await Promise.resolve();
      await Promise.resolve();

      // Still active on stitch submenu and selection preserved
      expect(editor.ui.submenu).toBe('stitch');
      const activeAfter = canvas.getActiveObject();
      expect(activeAfter.type).toBe('activeSelection');
      expect(activeAfter.getObjects()).toEqual(expect.arrayContaining([img1, img2]));

      // Switching directly to vertical stitch preserves selection and updates layout
      editorEl.querySelector('.tie-stitch-submenu [data-stitch="vertical"]').click();
      await Promise.resolve();
      await Promise.resolve();
      expect(editor.ui.submenu).toBe('stitch');
      expect(canvas.getActiveObject().type).toBe('activeSelection');
      expect(canvas.getActiveObject().getObjects()).toEqual(expect.arrayContaining([img1, img2]));

      // Selecting a shape while in stitch keeps stitch active; clicking stitch falls back to all visible unlocked images
      const rect = new fabric.Rect({ width: 50, height: 50 });
      canvas.add(rect);
      editor._graphics.createObjectProperties(rect);
      canvas.setActiveObject(rect);
      expect(editor.ui.submenu).toBe('stitch');
      editorEl.querySelector('.tie-stitch-submenu [data-stitch="horizontal"]').click();
      await Promise.resolve();
      await Promise.resolve();
      expect(canvas.getActiveObject().type).toBe('activeSelection');
      expect(canvas.getActiveObject().getObjects()).toEqual(
        expect.arrayContaining([img1, img2, img3])
      );

      // Persists gap & normalize config but does not save stitch as auto-restored activeMenu
      const gapInput = editorEl.querySelector('.tie-stitch-gap-input');
      gapInput.value = '16';
      gapInput.dispatchEvent(new Event('change', { bubbles: true }));
      const persisted = editor.getPersistentConfig();
      expect(persisted.tools.stitch).toEqual({ normalize: true, gap: 16 });
      expect(persisted.activeMenu).not.toBe('stitch');
    });

    it('disables stitch buttons when fewer than 2 images exist while keeping align buttons enabled for single image', async () => {
      const img1 = new fabric.Image(null, { width: 200, height: 100 });
      await editor.loadImageFromURL(img1, 'single.png');

      editorEl.querySelector('.tie-btn-stitch').click();

      expect(editorEl.querySelector('.tie-stitch-scope-badge').textContent).toBe('需至少 2 张图片');
      expect(
        editorEl.querySelector('[data-stitch="horizontal"]').getAttribute('aria-disabled')
      ).toBe('true');
      expect(
        editorEl.querySelector('[data-stitch="vertical"]').getAttribute('aria-disabled')
      ).toBe('true');
      expect(editorEl.querySelector('[data-align="centerX"]').getAttribute('aria-disabled')).toBe(
        'false'
      );
    });

    it('stops active SHAPE drawing mode when switching to stitch so dragging does not draw shapes', async () => {
      const canvas = editor._graphics.getCanvas();
      const img1 = new fabric.Image(null, { width: 200, height: 100 });
      const img2 = new fabric.Image(null, { width: 200, height: 100 });
      await editor.loadImageFromURL(img1, 'first.png');
      canvas.add(img2);
      editor._graphics.createObjectProperties(img2);

      // Enter shape tool and switch to circle (ellipse) drawing mode
      editorEl.querySelector('.tie-btn-shape').click();
      editorEl.querySelector('.tie-shape-button .circle').click();
      expect(editor.getDrawingMode()).toBe('SHAPE');

      // Switch to stitch tool
      editorEl.querySelector('.tie-btn-stitch').click();

      expect(editor.getDrawingMode()).toBe('NORMAL');
      expect(canvas.selection).toBe(true);

      // Simulate dragging on canvas; no circle/ellipse should be created
      const countBefore = canvas.getObjects().length;
      canvas.fire('mouse:down', { e: { clientX: 50, clientY: 50 }, pointer: { x: 50, y: 50 } });
      canvas.fire('mouse:move', { e: { clientX: 160, clientY: 140 }, pointer: { x: 160, y: 140 } });
      canvas.fire('mouse:up', { e: { clientX: 160, clientY: 140 }, pointer: { x: 160, y: 140 } });

      expect(canvas.getObjects()).toHaveLength(countBefore);
      expect(canvas.getObjects().some((obj) => obj.type === 'circle')).toBe(false);
    });
  });
});
