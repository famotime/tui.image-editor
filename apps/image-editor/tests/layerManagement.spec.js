import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Invoker from '@/invoker';
import commandFactory from '@/factory/command';
import { componentNames, commandNames as commands } from '@/consts';
import changeLayerOrderCommand from '@/command/changeLayerOrder';
import changeLayerOpacityCommand from '@/command/changeLayerOpacity';
import updateLayerCommand from '@/command/updateLayer';
import groupLayersCommand from '@/command/groupLayers';
import mergeLayersCommand from '@/command/mergeLayers';
import flipCommand from '@/command/flip';
import rotateCommand from '@/command/rotate';
import cropImageObjectCommand from '@/command/cropImageObject';
import Layer from '@/ui/layer';
import Locale from '@/ui/locale/locale';

describe('Layer Management & Multi-Image Addition', () => {
  let graphics, invoker, canvas, rect1, rect2, imgObj;

  beforeAll(() => {
    commandFactory.register(changeLayerOrderCommand);
    commandFactory.register(changeLayerOpacityCommand);
    commandFactory.register(updateLayerCommand);
    commandFactory.register(groupLayersCommand);
    commandFactory.register(mergeLayersCommand);
    commandFactory.register(flipCommand);
    commandFactory.register(rotateCommand);
    commandFactory.register(cropImageObjectCommand);
  });

  beforeEach(() => {
    graphics = new Graphics(document.createElement('canvas'));
    invoker = new Invoker();
    canvas = graphics.getCanvas();

    const mockBg = new fabric.Image(null, { width: 400, height: 300 });
    graphics.setCanvasImage('mockBg', mockBg);

    rect1 = new fabric.Rect({ width: 50, height: 50 });
    rect2 = new fabric.Rect({ width: 60, height: 60 });
    imgObj = new fabric.Image(null, { width: 80, height: 80 });

    graphics.add(rect1);
    graphics.createObjectProperties(rect1);

    graphics.add(rect2);
    graphics.createObjectProperties(rect2);

    graphics.add(imgObj);
    graphics.createObjectProperties(imgObj);
  });

  describe('Commands', () => {
    it('executes changeLayerOrder and restores on undo', async () => {
      const initialObjects = canvas.getObjects();
      expect(initialObjects.indexOf(rect1)).toBe(0);
      expect(initialObjects.indexOf(rect2)).toBe(1);
      expect(initialObjects.indexOf(imgObj)).toBe(2);

      // Move rect1 to index 2 (top)
      const command = commandFactory.create(commands.CHANGE_LAYER_ORDER, graphics, rect1.id, 2);
      await invoker.execute(command);

      expect(canvas.getObjects().indexOf(rect1)).toBe(2);

      // Undo
      await invoker.undo();
      expect(canvas.getObjects().indexOf(rect1)).toBe(0);

      // Redo
      await invoker.redo();
      expect(canvas.getObjects().indexOf(rect1)).toBe(2);
    });

    it('executes changeLayerOpacity and restores on undo', async () => {
      expect(rect1.opacity).toBe(1);

      const command = commandFactory.create(commands.CHANGE_LAYER_OPACITY, graphics, rect1.id, 0.4);
      await invoker.execute(command);

      expect(rect1.opacity).toBe(0.4);

      // Undo
      await invoker.undo();
      expect(rect1.opacity).toBe(1);

      // Redo
      await invoker.redo();
      expect(rect1.opacity).toBe(0.4);
    });

    it('changes background layer opacity with changeLayerOpacity', async () => {
      const bg = graphics.getCanvasImage();
      const command = commandFactory.create(commands.CHANGE_LAYER_OPACITY, graphics, 'background', 0.6);
      await invoker.execute(command);

      expect(bg.opacity).toBe(0.6);

      await invoker.undo();
      expect(bg.opacity).toBe(1);
    });
  });

  describe('Layer UI Component', () => {
    let container, layer, actions;

    beforeEach(() => {
      container = document.createElement('div');
      container.className = 'tui-image-editor-right-palette';
      container.innerHTML = `
        <div class="tui-image-editor-palette-header">
          <span class="tui-image-editor-palette-title">图层</span>
          <button type="button" class="tui-image-editor-palette-toggle-btn">▲</button>
        </div>
        <div class="tui-image-editor-palette-body tui-image-editor-layer-body"></div>
      `;

      actions = {
        addImage: jest.fn(),
        reorderLayer: jest.fn((id, toIndex) => {
          const obj = graphics.getObject(id);
          canvas.moveTo(obj, toIndex);
          return Promise.resolve();
        }),
        setLayerOpacity: jest.fn((id, opacity) => {
          const target = id === 'background' ? graphics.getCanvasImage() : graphics.getObject(id);
          if (target) {
            target.set('opacity', opacity);
          }
          return Promise.resolve();
        }),
        setLayerVisibility: jest.fn((id, visible) => {
          const target = id === 'background' ? graphics.getCanvasImage() : graphics.getObject(id);
          if (target) {
            target.set('visible', visible);
          }
        }),
        setLayerLock: jest.fn((id, locked) => {
          const target = graphics.getObject(id);
          if (target) {
            target.set({ selectable: !locked, evented: !locked });
          }
        }),
        removeLayer: jest.fn((id) => {
          const target = graphics.getObject(id);
          if (target) {
            canvas.remove(target);
          }
          return Promise.resolve();
        }),
        cloneLayer: jest.fn(),
        renameLayer: jest.fn((id, name) => {
          const target = graphics.getObject(id);
          if (target) {
            target.layerName = name;
          }
        }),
        selectLayer: jest.fn((id) => {
          const target = graphics.getObject(id);
          if (target) {
            canvas.setActiveObject(target);
          }
        }),
        selectLayers: jest.fn((ids) => {
          const objs = ids.map((id) => graphics.getObject(id)).filter(Boolean);
          if (objs.length >= 2) {
            canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas }));
          }
        }),
        setLayerBlendMode: jest.fn((id, blendMode) => {
          const target = graphics.getObject(id);
          if (target) {
            target.set('globalCompositeOperation', blendMode);
          }
          return Promise.resolve();
        }),
        stitchLayers: jest.fn(() => Promise.resolve()),
        alignLayers: jest.fn(() => Promise.resolve()),
        fitCanvasToLayers: jest.fn(() => Promise.resolve()),
        updateArtboardDimension: jest.fn(() => Promise.resolve()),
        setArtboardBackground: jest.fn(() => Promise.resolve()),
        getArtboard: () => ({ width: 400, height: 300, background: 'transparent' }),
        groupLayers: jest.fn(() => Promise.resolve()),
        ungroupLayer: jest.fn(() => Promise.resolve()),
        mergeDownLayer: jest.fn(() => Promise.resolve()),
        mergeVisibleLayers: jest.fn(() => Promise.resolve()),
        enterImageCropEdit: jest.fn(),
        getCanvas: () => canvas,
        getCanvasImage: () => graphics.getCanvasImage(),
        getObject: (id) => graphics.getObject(id),
      };

      layer = new Layer(container, { locale: new Locale({}) }, actions);
    });

    afterEach(() => {
      if (layer) {
        layer.destroy();
      }
    });

    it('renders list items for canvas objects and legacy background when present', () => {
      const items = container.querySelectorAll('.tie-layer-item');
      // 3 canvas objects + 1 legacy background layer = 4 items
      expect(items.length).toBe(4);
      expect(items[3].getAttribute('data-id')).toBe('background');
    });

    it('toggles visibility when eye button is clicked', () => {
      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      const visBtn = item.querySelector('.tie-layer-item-vis-btn');

      visBtn.click();
      expect(actions.setLayerVisibility).toHaveBeenCalledWith(String(rect1.id), false);
    });

    it('toggles lock when lock button is clicked', () => {
      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      const lockBtn = item.querySelector('.tie-layer-item-lock-btn');

      lockBtn.click();
      expect(actions.setLayerLock).toHaveBeenCalledWith(String(rect1.id), true);
    });

    it('calls removeLayer via context menu delete action', () => {
      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      item.querySelector('.tie-layer-item-more-btn').click();

      const delCtx = container.querySelector('.tie-ctx-item[data-ctx="delete"]');
      delCtx.click();
      expect(actions.removeLayer).toHaveBeenCalledWith(String(rect1.id));
    });

    it('synchronizes active object selection to UI list item and supports Ctrl/Shift multi-select', () => {
      canvas.setActiveObject(rect2);
      layer._syncSelection();

      const activeItem = container.querySelector('.tie-layer-item.active');
      expect(activeItem).not.toBeNull();
      expect(activeItem.getAttribute('data-id')).toBe(String(rect2.id));

      // Click rect1 then Ctrl+Click imgObj for multi-select
      const item1 = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      const itemImg = container.querySelector(`.tie-layer-item[data-id="${imgObj.id}"]`);
      item1.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      itemImg.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));

      expect(actions.selectLayers).toHaveBeenCalledWith([String(rect1.id), String(imgObj.id)]);
    });

    it('moves layer up, top, bottom, and clones via context menu', () => {
      const item1 = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      item1.querySelector('.tie-layer-item-more-btn').click();
      container.querySelector('.tie-ctx-item[data-ctx="up"]').click();
      expect(actions.reorderLayer).toHaveBeenCalledWith(String(rect1.id), 1);

      const item2 = container.querySelector(`.tie-layer-item[data-id="${rect2.id}"]`);
      item2.querySelector('.tie-layer-item-more-btn').click();
      container.querySelector('.tie-ctx-item[data-ctx="top"]').click();
      expect(actions.reorderLayer).toHaveBeenCalledWith(String(rect2.id), 2);

      item2.querySelector('.tie-layer-item-more-btn').click();
      container.querySelector('.tie-ctx-item[data-ctx="bottom"]').click();
      expect(actions.reorderLayer).toHaveBeenCalledWith(String(rect2.id), 0);

      item2.querySelector('.tie-layer-item-more-btn').click();
      container.querySelector('.tie-ctx-item[data-ctx="clone"]').click();
      expect(actions.cloneLayer).toHaveBeenCalledWith(String(rect2.id));
    });

    it('renames layer on inline edit', () => {
      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      const nameSpan = item.querySelector('.tie-layer-item-name');

      nameSpan.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

      const renameInput = item.querySelector('.tie-layer-rename-input');
      expect(renameInput).not.toBeNull();

      renameInput.value = 'New Layer Name';
      renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      expect(actions.renameLayer).toHaveBeenCalledWith(String(rect1.id), 'New Layer Name');
    });

    it('exposes hover tooltips on layer toolbar, row, and artboard buttons', () => {
      expect(container.querySelector('.tie-layer-add-btn').getAttribute('tooltip-content')).toBe(
        'Add Image'
      );
      expect(container.querySelector('.tie-layer-stitch-btn')).toBeNull();
      expect(container.querySelector('.tie-layer-stitch-popover')).toBeNull();
      expect(container.querySelector('.tie-layer-fit-btn').getAttribute('tooltip-content')).toBe(
        'Fit Canvas'
      );
      expect(
        container.querySelector('.tie-layer-artboard-size-btn').getAttribute('tooltip-content')
      ).toBe('Edit Canvas Size');
      expect(
        container.querySelector('.tie-artboard-bg-white').getAttribute('tooltip-content')
      ).toBe('White');
      expect(
        container.querySelector('.tie-artboard-bg-transparent').getAttribute('tooltip-content')
      ).toBe('Transparent');

      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      expect(item.querySelector('.tie-layer-item-vis-btn').getAttribute('tooltip-content')).toBe(
        'Hide'
      );
      expect(item.querySelector('.tie-layer-item-lock-btn').getAttribute('tooltip-content')).toBe(
        'Lock'
      );
      expect(item.querySelector('.tie-layer-item-more-btn').getAttribute('tooltip-content')).toBe(
        'More'
      );
      expect(item.querySelector('.tie-layer-item-drag-handle').getAttribute('tooltip-content')).toBe(
        'Drag to reorder'
      );

      const zh = new Locale({
        'Add Image': '添加图片',
        'Fit Canvas': '画布贴合图层',
        Canvas: '画板',
        Hide: '隐藏',
        Lock: '锁定',
      });
      layer.destroy();
      layer = new Layer(container, { locale: zh }, actions);
      expect(container.querySelector('.tie-layer-add-btn').textContent).toContain('添加图片');
      expect(container.querySelector('.tie-layer-artboard-label').textContent).toBe('画板');
      expect(container.querySelector('.tie-layer-fit-btn').getAttribute('tooltip-content')).toBe(
        '画布贴合图层'
      );
      const zhItem = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      expect(zhItem.querySelector('.tie-layer-item-vis-btn').getAttribute('tooltip-content')).toBe(
        '隐藏'
      );
    });

    it('renders Lucide wireframe icons for V2 toolbar, thumbnails, and layer items', () => {
      const addBtn = container.querySelector('.tie-layer-add-btn');
      const fitBtn = container.querySelector('.tie-layer-fit-btn');
      expect(addBtn.querySelector('svg.lucide-icon')).not.toBeNull();
      expect(fitBtn.querySelector('svg.lucide-icon')).not.toBeNull();

      const item = container.querySelector(`.tie-layer-item[data-id="${rect1.id}"]`);
      expect(item.querySelector('.tie-layer-item-drag-handle svg.lucide-icon')).not.toBeNull();
      expect(item.querySelector('.tie-layer-item-thumb')).not.toBeNull();
      expect(item.querySelector('.tie-layer-item-vis-btn svg.lucide-icon')).not.toBeNull();
      expect(item.querySelector('.tie-layer-item-lock-btn svg.lucide-icon')).not.toBeNull();
      expect(item.querySelector('.tie-layer-item-more-btn svg.lucide-icon')).not.toBeNull();
    });

    it('unbinds canvas listeners on destroy to prevent memory leaks', () => {
      const offSpy = jest.spyOn(canvas, 'off');
      layer.destroy();

      expect(offSpy).toHaveBeenCalled();
    });

    it('formats layer labels, collapses strokeGroup paths, and excludes untagged helper objects', () => {
      const circle = new fabric.Circle({ radius: 20 });
      const triangle = new fabric.Triangle({ width: 20, height: 20 });
      const text = new fabric.IText('HelloWorld123456', {});
      const untaggedBrushPath = new fabric.Path('M 0 0 L 10 10');
      const groupedStroke1 = new fabric.Path('M 0 0 L 5 5');
      groupedStroke1.layerGroupId = 'stroke-group-1';
      const groupedStroke2 = new fabric.Path('M 5 5 L 15 15');
      groupedStroke2.layerGroupId = 'stroke-group-1';
      const cropzone = new fabric.Rect({ width: 10, height: 10 });
      cropzone.isCropzone = true;

      [circle, triangle, text, untaggedBrushPath, groupedStroke1, groupedStroke2, cropzone].forEach(
        (obj) => {
          graphics.add(obj);
          graphics.createObjectProperties(obj);
        }
      );
      layer.refresh();

      const names = Array.from(container.querySelectorAll('.tie-layer-item-name')).map((el) =>
        el.textContent.trim()
      );
      expect(names).toContain('"HelloWorld12"');
      expect(names.some((n) => n.startsWith('Triangle'))).toBe(true);
      expect(names.some((n) => n.startsWith('Circle'))).toBe(true);
      expect(names.some((n) => n.includes('涂鸦图层') && n.includes('(2)'))).toBe(true);
      // 3 initial + circle + triangle + text + 1 collapsed strokeGroup + background = 8
      expect(container.querySelectorAll('.tie-layer-item').length).toBe(8);
    });

    it('handles blend mode, opacity slider, fit canvas, artboard bar, and background unlock', () => {
      canvas.setActiveObject(rect2);

      const blendSelect = container.querySelector('.tie-layer-blend-select');
      blendSelect.value = 'multiply';
      blendSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(actions.setLayerBlendMode).toHaveBeenCalledWith(String(rect2.id), 'multiply');

      const opacityRange = container.querySelector('.tie-layer-opacity-range');
      opacityRange.value = '45';
      opacityRange.dispatchEvent(new Event('input', { bubbles: true }));
      expect(rect2.opacity).toBe(0.45);
      opacityRange.dispatchEvent(new Event('change', { bubbles: true }));
      expect(actions.setLayerOpacity).toHaveBeenCalledWith(String(rect2.id), 0.45);

      // Fit canvas
      container.querySelector('.tie-layer-fit-btn').click();
      expect(actions.fitCanvasToLayers).toHaveBeenCalled();

      // When all layers are hidden (including background), fit canvas button is disabled
      actions.fitCanvasToLayers.mockClear();
      const bgImg = graphics.getCanvasImage();
      [rect1, rect2, imgObj, bgImg].forEach((o) => o && o.set('visible', false));
      layer.refresh();
      const fitBtn = container.querySelector('.tie-layer-fit-btn');
      expect(fitBtn.getAttribute('aria-disabled')).toBe('true');
      expect(fitBtn.classList.contains('disabled')).toBe(true);
      fitBtn.click();
      expect(actions.fitCanvasToLayers).not.toHaveBeenCalled();
      rect1.set('visible', true);
      layer.refresh();
      expect(fitBtn.getAttribute('aria-disabled')).toBe('false');

      // Artboard bar size & background
      expect(container.querySelector('.tie-layer-artboard-size-text').textContent).toBe('400 × 300');
      container.querySelector('.tie-artboard-bg-white').click();
      expect(actions.setArtboardBackground).toHaveBeenCalledWith('#ffffff');

      const bgLockBtn = container.querySelector(
        '.tie-layer-item[data-id="background"] .tie-layer-item-lock-btn'
      );
      bgLockBtn.click();
      expect(actions.setLayerLock).toHaveBeenCalledWith('background', false);
    });
  });

  describe('Phase 4 Commands (Blend Mode, Group/Ungroup, Merge)', () => {
    it('executes blendMode, group/ungroup, and mergeDown with undo/redo', async () => {
      await invoker.execute(
        commandFactory.create(commands.UPDATE_LAYER, graphics, 'blendMode', rect1.id, {
          blendMode: 'multiply',
        })
      );
      expect(rect1.globalCompositeOperation).toBe('multiply');
      await invoker.undo();
      expect(rect1.globalCompositeOperation).toBe('source-over');

      // Group rect1 & rect2
      const groupProps = await invoker.execute(
        commandFactory.create(commands.GROUP_LAYERS, graphics, 'group', {
          targetIds: [rect1.id, rect2.id],
          layerName: 'MergedGroup',
        })
      );
      const groupObj = graphics.getObject(groupProps.id);
      expect(groupObj.type).toBe('group');
      expect(groupObj.layerName).toBe('MergedGroup');

      await invoker.undo();
      expect(canvas.getObjects()).toContain(rect1);
      expect(canvas.getObjects()).toContain(rect2);

      // Merge down rect2 onto rect1
      await invoker.execute(
        commandFactory.create(commands.MERGE_LAYERS, graphics, 'mergeDown', {
          targetId: rect2.id,
        })
      );
      expect(canvas.getObjects()).not.toContain(rect1);
      expect(canvas.getObjects()).not.toContain(rect2);
      expect(canvas.getObjects().some((o) => o.type === 'image')).toBe(true);

      await invoker.undo();
      expect(canvas.getObjects()).toContain(rect1);
      expect(canvas.getObjects()).toContain(rect2);
    });
  });

  describe('Multi-Image Drag & Drop Interaction', () => {
    it('successfully finishes dragging added image without getting stuck to cursor', () => {
      const addedImg = new fabric.Image(null, { width: 120, height: 120, left: 100, top: 100 });
      graphics._callbackAfterLoadingImageObject(addedImg);

      expect(canvas.getActiveObject()).toBe(addedImg);

      // Simulate mousedown
      const evt = { clientX: 100, clientY: 100, preventDefault: jest.fn() };
      canvas.fire('mouse:down', { target: addedImg, e: evt });
      expect(graphics._dragState).not.toBeNull();

      // Simulate moving
      addedImg.set({ left: 160, top: 180 });
      canvas.fire('object:moving', { target: addedImg, e: evt });

      // Simulate mouseup
      canvas.fire('mouse:up', { target: addedImg, e: evt });
      canvas.fire('object:modified', { target: addedImg, e: evt });

      // Drag state should be cleanly cleared and object dropped at new coordinates
      expect(graphics._dragState).toBeNull();
      expect(addedImg.left).toBe(160);
      expect(addedImg.top).toBe(180);
    });
  });

  describe('1:1 Resolution Preservation for Added Image Objects', () => {
    it('preserves 1:1 original pixel resolution when oversized image is added to canvas', () => {
      const largeImg = new fabric.Image(null, { width: 1000, height: 800 });
      // canvas is 400x300; added image should preserve 1:1 scale for stitching fidelity
      graphics._callbackAfterLoadingImageObject(largeImg);

      expect(largeImg.scaleX).toBe(1);
      expect(largeImg.scaleY).toBe(1);
      expect(largeImg.getScaledWidth()).toBe(1000);
      expect(largeImg.getScaledHeight()).toBe(800);
    });
  });

  describe('Tool Scoping to Current Image Layer (Flip, Rotate, Crop)', () => {
    let mockBg;

    beforeEach(() => {
      mockBg = graphics.getCanvasImage();
    });

    it('flips only the active image layer without affecting background or other objects', async () => {
      canvas.setActiveObject(imgObj);

      const command = commandFactory.create(commands.FLIP_IMAGE, graphics, 'flipX');
      await invoker.execute(command);

      expect(imgObj.flipX).toBe(true);
      expect(mockBg.flipX).toBeFalsy();
      expect(rect1.flipX).toBeFalsy();
      expect(rect2.flipX).toBeFalsy();

      // Undo restores the layer flip
      await invoker.undo();
      expect(imgObj.flipX).toBe(false);
      expect(mockBg.flipX).toBeFalsy();

      // Redo restores the layer flip even if activeObject is cleared
      canvas.discardActiveObject();
      await invoker.redo();
      expect(imgObj.flipX).toBe(true);
      expect(mockBg.flipX).toBeFalsy();
    });

    it('rotates only the active image layer without adjusting canvas dimension or rotating other objects', async () => {
      canvas.setActiveObject(imgObj);

      const command = commandFactory.create(commands.ROTATE_IMAGE, graphics, 'rotate', 90);
      await invoker.execute(command);

      expect(imgObj.angle).toBe(90);
      expect(mockBg.angle).toBeFalsy();
      expect(rect1.angle).toBeFalsy();
      expect(rect2.angle).toBeFalsy();

      // Undo restores the layer angle
      await invoker.undo();
      expect(imgObj.angle).toBe(0);
      expect(mockBg.angle).toBeFalsy();
    });

    it('crops only the active image layer without replacing canvas background or clearing other objects', async () => {
      canvas.setActiveObject(imgObj);
      const cropper = graphics.getComponent(componentNames.CROPPER);
      cropper.start();

      expect(cropper.getTargetObject()).toBe(imgObj);

      const cropRect = { left: 10, top: 10, width: 40, height: 40 };
      const croppedData = cropper.getCroppedImageData(cropRect);

      expect(croppedData.targetId).toBe(imgObj.id);

      // Execute cropImageObject command
      const command = commandFactory.create(
        commands.CROP_IMAGE_OBJECT,
        graphics,
        imgObj.id,
        cropRect,
        croppedData.url
      );
      await invoker.execute(command);

      // Verify that layer properties updated to cropped bounding box
      expect(imgObj.left).toBe(10);
      expect(imgObj.top).toBe(10);
      expect(imgObj.width).toBe(40);
      expect(imgObj.height).toBe(40);

      // Verify background and other layer objects are preserved intact on canvas
      expect(graphics.getCanvasImage()).toBe(mockBg);
      expect(canvas.getObjects()).toContain(rect1);
      expect(canvas.getObjects()).toContain(rect2);
      expect(canvas.getObjects()).toContain(imgObj);

      // Undo restores layer dimensions and positions
      await invoker.undo();
      expect(imgObj.width).toBe(80);
      expect(imgObj.height).toBe(80);
      expect(canvas.getObjects()).toContain(rect1);
      expect(canvas.getObjects()).toContain(rect2);

      cropper.end();
    });

    it('should never list internal cropzone/resizezone/compresszone objects in the layer panel', () => {
      const container = document.createElement('div');
      container.innerHTML = '<div class="tui-image-editor-layer-body"></div>';
      const panel = new Layer(
        container,
        { locale: new Locale({}) },
        {
          getCanvas: () => canvas,
          getCanvasImage: () => graphics.getCanvasImage(),
          getObject: (id) => graphics.getObject(id),
        }
      );
      const normalImg = new fabric.Image(null, { left: 0, top: 0, width: 40, height: 40 });
      const cropzone = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50 });
      cropzone.type = 'cropzone';
      const resizezone = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50 });
      resizezone.type = 'resizezone';
      const compresszone = new fabric.Rect({ left: 0, top: 0, width: 50, height: 50 });
      compresszone.type = 'compresszone';

      canvas.clear();
      canvas.add(normalImg, cropzone, resizezone, compresszone);
      const { isManageableLayerObject } = require('@/helper/artboardClipHelper');
      expect(isManageableLayerObject(normalImg)).toBe(true);
      expect(isManageableLayerObject(cropzone)).toBe(false);
      expect(isManageableLayerObject(resizezone)).toBe(false);
      expect(isManageableLayerObject(compresszone)).toBe(false);
      panel.refresh();

      const items = container.querySelectorAll('.tie-layer-item:not(.tie-layer-bg-item)');
      expect(items.length).toBe(1);
      panel.destroy();
    });

    it('should preserve object stacking and keep controls above overlay on Fabric canvas', () => {
      expect(canvas.preserveObjectStacking).toBe(true);
      expect(canvas.controlsAboveOverlay).toBe(true);
    });

    it('should highlight editing layer or artboard bar based on active edit context', () => {
      const container = document.createElement('div');
      container.innerHTML = '<div class="tui-image-editor-layer-body"></div>';
      let currentContext = { mode: 'crop', scope: 'layer', targetId: String(imgObj.id) };
      const panel = new Layer(
        container,
        { locale: new Locale({ Cropping: '裁剪中', Resizing: '调整尺寸' }) },
        {
          getCanvas: () => canvas,
          getCanvasImage: () => null,
          getObject: (id) => graphics.getObject(id),
          getArtboard: () => ({ width: 800, height: 600, background: 'transparent' }),
          getEditContext: () => currentContext,
        }
      );

      canvas.discardActiveObject();
      panel.refresh();

      const imgRow = container.querySelector(`.tie-layer-item[data-id="${imgObj.id}"]`);
      expect(imgRow.classList.contains('active')).toBe(true);
      expect(imgRow.classList.contains('editing')).toBe(true);
      expect(imgRow.querySelector('.tie-layer-item-edit-badge')).toBeNull();

      currentContext = { mode: 'resize', scope: 'artboard', targetId: null };
      panel.refresh();
      const artboardBar = container.querySelector('.tie-layer-artboard-bar');
      expect(artboardBar.classList.contains('editing')).toBe(true);
      expect(container.querySelector('.tie-layer-artboard-edit-tag')).toBeNull();

      // Stopping crop drawing mode must clear editContext (never leave artboard highlighted)
      graphics.startDrawingMode('CROPPER');
      expect(graphics.getActiveEditContext()).not.toBeNull();
      graphics.stopDrawingMode();
      expect(graphics.getActiveEditContext()).toBeNull();

      panel.destroy();
    });

    it('should clamp and auto-flip fixed context menu within viewport and dismiss on Escape', () => {
      const container = document.createElement('div');
      container.innerHTML = '<div class="tui-image-editor-layer-body"></div>';
      const panel = new Layer(
        container,
        { locale: new Locale({}) },
        {
          getCanvas: () => canvas,
          getCanvasImage: () => null,
          getObject: (id) => graphics.getObject(id),
        }
      );

      const menu = container.querySelector('.tie-layer-context-menu');
      menu.getBoundingClientRect = () => ({ width: 160, height: 280 });
      Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });

      panel._showContextMenu(String(imgObj.id), 980, 580);
      expect(menu.style.display).toBe('block');
      expect(parseInt(menu.style.left, 10)).toBeLessThanOrEqual(1000 - 160 - 8);
      expect(parseInt(menu.style.top, 10)).toBeLessThanOrEqual(600 - 280 - 8);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(menu.style.display).toBe('none');

      panel.destroy();
    });
  });
});

