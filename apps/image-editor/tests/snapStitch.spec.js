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
  computeTrimOverlapPlan,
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

    it('computes short-edge trim overlap plans for left/right/center aligned, flipped, and non-overlapping images', () => {
      // Left-aligned vertical stack: top [0..800], bottom [0..1000] -> trim right 200px of bottom
      const leftA = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 0, width: 800, height: 200 });
      const leftB = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 200, width: 1000, height: 200 });
      const leftPlan = computeTrimOverlapPlan([leftA, leftB], 'horizontal');
      expect(leftPlan).toMatchObject({ status: 'ready', axis: 'horizontal', targetSize: 800 });
      expect(leftPlan.operations).toHaveLength(1);
      expect(leftPlan.operations[0]).toMatchObject({ obj: leftB, cropX: 0, width: 800, targetLeft: 0 });

      // Right-aligned vertical stack: top [200..1000], bottom [0..1000] -> trim left 200px of bottom
      const rightA = new fabric.Image(null, { originX: 'left', originY: 'top', left: 200, top: 0, width: 800, height: 200 });
      const rightB = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 200, width: 1000, height: 200 });
      const rightPlan = computeTrimOverlapPlan([rightA, rightB], 'horizontal');
      expect(rightPlan.operations[0]).toMatchObject({ obj: rightB, cropX: 200, width: 800, targetLeft: 200 });

      // Horizontally flipped image: trimming screen-right excess advances cropX instead of keeping cropX=0
      const flippedB = new fabric.Image(null, {
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 200,
        width: 1000,
        height: 200,
        flipX: true,
      });
      const flippedPlan = computeTrimOverlapPlan([leftA, flippedB], 'horizontal');
      expect(flippedPlan.operations[0]).toMatchObject({ obj: flippedB, cropX: 200, width: 800, targetLeft: 0 });

      // Disjoint on target axis -> noOverlap
      const disjointA = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 0, width: 100, height: 100 });
      const disjointB = new fabric.Image(null, { originX: 'left', originY: 'top', left: 200, top: 200, width: 100, height: 100 });
      expect(computeTrimOverlapPlan([disjointA, disjointB], 'horizontal').status).toBe('noOverlap');

      // Already equal width -> alreadyAligned
      const eqA = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 0, width: 200, height: 100 });
      const eqB = new fabric.Image(null, { originX: 'left', originY: 'top', left: 0, top: 100, width: 200, height: 150 });
      expect(computeTrimOverlapPlan([eqA, eqB], 'horizontal').status).toBe('alreadyAligned');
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

      // Persists sizeMode & gap config but does not save stitch as auto-restored activeMenu
      const gapInput = editorEl.querySelector('.tie-stitch-gap-input');
      gapInput.value = '16';
      gapInput.dispatchEvent(new Event('change', { bubbles: true }));
      const persisted = editor.getPersistentConfig();
      expect(persisted.tools.stitch).toEqual({
        sizeMode: 'matchFirst',
        normalize: true,
        gap: 16,
        borderWidth: 0,
        borderColor: '#ffbb3b',
      });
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

    it('trims overflowing aligned image to short edge non-destructively, fits artboard, and restores on single undo', async () => {
      const canvas = editor._graphics.getCanvas();
      const wideImg = new fabric.Image(null, { width: 300, height: 120 });
      const narrowImg = new fabric.Image(null, { width: 200, height: 100 });
      await editor.loadImageFromURL(wideImg, 'bottom-wide.png');
      canvas.add(narrowImg);
      editor._graphics.createObjectProperties(narrowImg);

      // Enter stitch, choose keep-original mode, stitch vertically then align left
      editorEl.querySelector('.tie-btn-stitch').click();
      const modeSelect = editorEl.querySelector('.tie-stitch-size-mode-select');
      modeSelect.value = 'none';
      modeSelect.dispatchEvent(new Event('change', { bubbles: true }));

      editorEl.querySelector('[data-stitch="vertical"]').click();
      await Promise.resolve();
      await Promise.resolve();
      editorEl.querySelector('[data-align="left"]').click();
      await Promise.resolve();
      await Promise.resolve();

      const trimBtn = editorEl.querySelector('[data-trim-overlap]');
      expect(trimBtn.getAttribute('aria-disabled')).toBe('false');
      expect(trimBtn.getAttribute('tooltip-content')).toBe('按短边裁切（裁切多余宽度至 200px）');

      // Trim excess width to short edge (200px)
      trimBtn.click();
      await Promise.resolve();
      await Promise.resolve();

      expect(wideImg.width).toBeCloseTo(200, 1);
      expect(wideImg.cropX).toBeCloseTo(0, 1);
      expect(wideImg.__naturalWidth).toBe(300);
      expect(editor.getArtboard()).toMatchObject({ width: 200, height: 220 });
      expect(canvas.getActiveObject().type).toBe('activeSelection');
      expect(trimBtn.getAttribute('aria-disabled')).toBe('true');
      expect(trimBtn.getAttribute('tooltip-content')).toBe('图片已齐平，无需裁切');

      // Single undo restores both image crop, artboard size, and layer panel artboard display
      await editor.undo();
      expect(wideImg.width).toBeCloseTo(300, 1);
      expect(editor.getArtboard()).toMatchObject({ width: 300, height: 220 });
      expect(editorEl.querySelector('.tie-layer-artboard-size-text').textContent).toBe('300 × 220');
    });

    it('supports cropToMin size mode during horizontal stitching without scaling and restores on undo', async () => {
      const canvas = editor._graphics.getCanvas();
      const tallImg = new fabric.Image(null, { width: 300, height: 200 });
      const shortImg = new fabric.Image(null, { width: 200, height: 100 });
      await editor.loadImageFromURL(tallImg, 'tall.png');
      canvas.add(shortImg);
      editor._graphics.createObjectProperties(shortImg);

      editorEl.querySelector('.tie-btn-stitch').click();
      const modeSelect = editorEl.querySelector('.tie-stitch-size-mode-select');
      modeSelect.value = 'cropToMin';
      modeSelect.dispatchEvent(new Event('change', { bubbles: true }));

      editorEl.querySelector('[data-stitch="horizontal"]').click();
      await Promise.resolve();
      await Promise.resolve();

      expect(tallImg.scaleX).toBe(1);
      expect(tallImg.scaleY).toBe(1);
      expect(tallImg.cropY).toBeCloseTo(50, 1);
      expect(tallImg.height).toBeCloseTo(100, 1);
      expect(editor.getArtboard()).toMatchObject({ width: 500, height: 100 });

      await editor.undo();
      expect(tallImg.cropY).toBe(0);
      expect(tallImg.height).toBe(200);
    });

    it('applies gap immediately when pressing Enter in gap input using last stitch direction', async () => {
      const canvas = editor._graphics.getCanvas();
      const img1 = new fabric.Image(null, { width: 100, height: 100 });
      const img2 = new fabric.Image(null, { width: 100, height: 100 });
      await editor.loadImageFromURL(img1, 'one.png');
      canvas.add(img2);
      editor._graphics.createObjectProperties(img2);

      editorEl.querySelector('.tie-btn-stitch').click();
      editorEl.querySelector('[data-stitch="vertical"]').click();
      await Promise.resolve();
      await Promise.resolve();

      expect(editor.getArtboard()).toMatchObject({ width: 100, height: 200 });

      const gapInput = editorEl.querySelector('.tie-stitch-gap-input');
      gapInput.value = '24';
      gapInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true })
      );
      await Promise.resolve();
      await Promise.resolve();

      expect(editor.getArtboard()).toMatchObject({ width: 100, height: 224 });
      expect(editor.getPersistentConfig().tools.stitch.gap).toBe(24);
    });

    it('uniformly adjusts border width and color on selected image layers with palette and undo support', async () => {
      const canvas = editor._graphics.getCanvas();
      const img1 = new fabric.Image(null, { width: 120, height: 100 });
      const img2 = new fabric.Image(null, { width: 120, height: 100 });
      const rect = new fabric.Rect({ width: 50, height: 50, strokeWidth: 2, stroke: '#111111' });
      await editor.loadImageFromURL(img1, 'b1.png');
      canvas.add(img2);
      editor._graphics.createObjectProperties(img2);
      canvas.add(rect);
      editor._graphics.createObjectProperties(rect);

      editorEl.querySelector('.tie-btn-stitch').click();
      expect(editorEl.querySelector('[data-stitch="horizontal"] label').textContent).toBe('横拼');
      expect(editorEl.querySelector('[data-stitch="vertical"] label').textContent).toBe('纵拼');

      const borderGroup = editorEl.querySelector('.tie-stitch-border-group');
      expect(borderGroup.getAttribute('aria-disabled')).toBe('false');
      expect(borderGroup.querySelector('.tie-stitch-border-label').textContent).toBe('边框');
      expect(borderGroup.querySelector('.tie-stitch-border-color label').textContent).toBe('');
      expect(borderGroup.querySelector('.tie-stitch-border-range')).toBeNull();
      expect(
        editorEl.querySelector('.tie-stitch-border-color .color-picker-control')
      ).not.toBeNull();
      expect(editorEl.querySelector('.tie-stitch-border-color .tie-colorpicker-custom-btn')).not.toBeNull();

      // Typing (silent preview) then pressing Enter / change (committed)
      const borderWidthInput = editorEl.querySelector('.tie-stitch-border-width-input');
      borderWidthInput.value = '8';
      borderWidthInput.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
      expect(img1.strokeWidth).toBe(8);
      expect(img2.strokeWidth).toBe(8);
      expect(img1.strokeUniform).toBe(true);
      expect(rect.strokeWidth).toBe(2);

      borderWidthInput.value = '12';
      borderWidthInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true })
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(img1.strokeWidth).toBe(12);
      expect(img2.strokeWidth).toBe(12);
      expect(img1.stroke).toBe('#ffbb3b');
      expect(img2.stroke).toBe('#ffbb3b');

      // Change color via colorpicker
      editor.ui.stitch._els.borderColorpicker.fire('change', '#ff4040');
      await Promise.resolve();
      await Promise.resolve();
      expect(img1.stroke).toBe('#ff4040');
      expect(img2.stroke).toBe('#ff4040');

      // Undo color, then undo width back to pre-drag 0
      await editor.undo();
      expect(img1.stroke).toBe('#ffbb3b');
      await editor.undo();
      expect(img1.strokeWidth).toBe(0);
      expect(img2.strokeWidth).toBe(0);

      // Clearing selection disables border controls
      canvas.discardActiveObject();
      canvas.fire('selection:cleared');
      expect(borderGroup.getAttribute('aria-disabled')).toBe('true');
    });
  });
});
