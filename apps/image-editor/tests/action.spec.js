import { fabric } from 'fabric';
import ImageEditor from '@/imageEditor';
import { FEATURE_FLAGS } from '@/featureFlags/featureFlags';

import '@/command/loadImage';
import '@/command/updateLayer';

describe('UI', () => {
  let actions, imageEditorMock, mockImage;
  let originalMenus, originalHelpMenus, originalPanels;

  beforeEach(() => {
    originalMenus = { ...FEATURE_FLAGS.menus };
    originalHelpMenus = { ...FEATURE_FLAGS.helpMenus };
    originalPanels = { ...FEATURE_FLAGS.panels };
    imageEditorMock = new ImageEditor(document.createElement('div'), {
      includeUI: {
        loadImage: false,
        initMenu: 'flip',
        menuBarPosition: 'bottom',
        applyCropSelectionStyle: true,
      },
    });
    actions = imageEditorMock.getActions();
    mockImage = new fabric.Image();
    imageEditorMock._graphics.setCanvasImage('mockImage', mockImage);
  });

  afterEach(() => {
    Object.assign(FEATURE_FLAGS.menus, originalMenus);
    Object.assign(FEATURE_FLAGS.helpMenus, originalHelpMenus);
    Object.assign(FEATURE_FLAGS.panels, originalPanels);
    if (imageEditorMock) {
      imageEditorMock.destroy();
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  describe('mainAction', () => {
    let mainAction;

    beforeEach(() => {
      mainAction = actions.main;
    });

    it('should be executed When the initLoadImage action occurs', async () => {
      const loadImageFromURLSpy = jest
        .spyOn(imageEditorMock, 'loadImageFromURL')
        .mockReturnValue(Promise.resolve(300));
      const clearUndoStackSpy = jest.spyOn(imageEditorMock, 'clearUndoStack');
      const resizeEditorSpy = jest.spyOn(imageEditorMock.ui, 'resizeEditor');

      await mainAction.initLoadImage('path', 'imageName');

      expect(loadImageFromURLSpy).toHaveBeenCalled();
      expect(clearUndoStackSpy).toHaveBeenCalled();
      expect(resizeEditorSpy).toHaveBeenCalled();
    });

    it('should be executed When the undo action occurs', () => {
      jest.spyOn(imageEditorMock, 'isEmptyUndoStack').mockReturnValue(false);
      const undoSpy = jest.spyOn(imageEditorMock, 'undo').mockReturnValue({ then: () => {} });

      mainAction.undo();

      expect(undoSpy).toHaveBeenCalled();
    });

    it('should be executed When the redo action occurs', () => {
      jest.spyOn(imageEditorMock, 'isEmptyRedoStack').mockReturnValue(false);
      const redoSpy = jest.spyOn(imageEditorMock, 'redo').mockReturnValue({ then: () => {} });

      mainAction.redo();

      expect(redoSpy).toHaveBeenCalled();
    });

    it('should be executed When the delete action occurs', () => {
      imageEditorMock.activeObjectId = 10;
      imageEditorMock.removeActiveObject = jest.fn();

      mainAction.delete();

      expect(imageEditorMock.removeActiveObject).toHaveBeenCalled();
      expect(imageEditorMock.activeObjectId).toBeNull();
    });

    it('should be run and the enabled state should be changed When the deleteAll action occurs', () => {
      imageEditorMock.clearObjects = jest.fn();
      const changeHelpButtonEnabledSpy = jest.spyOn(imageEditorMock.ui, 'changeHelpButtonEnabled');

      mainAction.deleteAll();

      expect(imageEditorMock.clearObjects).toHaveBeenCalled();
      expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'delete', false);
      expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(2, 'deleteAll', false);
    });

    it('should be executed When the load action occurs', async () => {
      const loadImageFromFileSpy = jest
        .spyOn(imageEditorMock, 'loadImageFromFile')
        .mockReturnValue(Promise.resolve());
      const clearUndoStackSpy = jest.spyOn(imageEditorMock, 'clearUndoStack');
      const resizeEditorSpy = jest.spyOn(imageEditorMock.ui, 'resizeEditor');

      global.URL.createObjectURL = jest.fn();

      await mainAction.load();

      expect(loadImageFromFileSpy).toHaveBeenCalled();
      expect(clearUndoStackSpy).toHaveBeenCalled();
      expect(resizeEditorSpy).toHaveBeenCalled();
    });

    it('should reset zoom and resize editor when zoomReset action occurs', () => {
      const resetZoomSpy = jest.spyOn(imageEditorMock._graphics, 'resetZoom');
      const resizeEditorSpy = jest.spyOn(imageEditorMock.ui, 'resizeEditor');

      mainAction.zoomReset();

      expect(resetZoomSpy).toHaveBeenCalled();
      expect(resizeEditorSpy).toHaveBeenCalled();
    });
  });

  describe('shapeAction', () => {
    let shapeAction;

    beforeEach(() => {
      shapeAction = actions.shape;
    });

    it('should be executed When the changeShape action occurs', () => {
      imageEditorMock.activeObjectId = 10;
      imageEditorMock.changeShape = jest.fn();

      shapeAction.changeShape({ strokeWidth: '#000000' });

      expect(imageEditorMock.changeShape).toHaveBeenCalledWith(
        10,
        { strokeWidth: '#000000' },
        undefined
      );
    });

    it('should be executed When the setDrawingShape action occurs', () => {
      imageEditorMock.setDrawingShape = jest.fn();

      shapeAction.setDrawingShape();

      expect(imageEditorMock.setDrawingShape).toHaveBeenCalled();
    });
  });

  describe('cropAction', () => {
    let cropAction;

    beforeEach(() => {
      cropAction = actions.crop;
    });

    it('should be executed when the crop action occurs', async () => {
      const getCropzoneRectSpy = jest
        .spyOn(imageEditorMock, 'getCropzoneRect')
        .mockReturnValue(true);
      const cropSpy = jest.spyOn(imageEditorMock, 'crop').mockReturnValue(Promise.resolve());
      const stopDrawingModeSpy = jest.spyOn(imageEditorMock, 'stopDrawingMode');
      imageEditorMock.ui.changeMenu = jest.fn();

      await cropAction.crop();

      expect(getCropzoneRectSpy).toHaveBeenCalled();
      expect(cropSpy).toHaveBeenCalled();
      expect(stopDrawingModeSpy).toHaveBeenCalled();
    });

    it('should be executed When the cancel action occurs', () => {
      const stopDrawingModeSpy = jest.spyOn(imageEditorMock, 'stopDrawingMode');
      imageEditorMock.ui.changeMenu = jest.fn();

      cropAction.cancel();

      expect(stopDrawingModeSpy).toHaveBeenCalled();
      expect(imageEditorMock.ui.changeMenu).toHaveBeenCalled();
    });
  });

  describe('flipAction', () => {
    let flipAction;

    beforeEach(() => {
      flipAction = actions.flip;
    });

    it('should be executed When the flip(flipType) action occurs', () => {
      imageEditorMock.flipX = jest.fn();
      imageEditorMock.flipY = jest.fn();

      flipAction.flip('flipX');
      expect(imageEditorMock.flipX).toHaveBeenCalled();

      flipAction.flip('flipY');
      expect(imageEditorMock.flipY).toHaveBeenCalled();
    });
  });

  describe('rotateAction', () => {
    let rotateAction;

    beforeEach(() => {
      rotateAction = actions.rotate;
    });

    it('should be executed When the rotate action occurs', () => {
      const resizeEditorSpy = jest.spyOn(imageEditorMock.ui, 'resizeEditor');
      imageEditorMock.rotate = jest.fn();

      rotateAction.rotate(30);

      expect(imageEditorMock.rotate).toHaveBeenCalledWith(30, undefined);
      expect(resizeEditorSpy).toHaveBeenCalled();
    });

    it('should be executed When the setAngle action occurs', () => {
      const resizeEditorSpy = jest.spyOn(imageEditorMock.ui, 'resizeEditor');
      imageEditorMock.setAngle = jest.fn();

      rotateAction.setAngle(30);

      expect(imageEditorMock.setAngle).toHaveBeenCalledWith(30, undefined);
      expect(resizeEditorSpy).toHaveBeenCalled();
    });
  });

  describe('textAction', () => {
    let textAction;

    beforeEach(() => {
      textAction = actions.text;
    });

    it('should be executed When the changeTextStyle action occurs', () => {
      imageEditorMock.activeObjectId = 10;
      imageEditorMock.changeTextStyle = jest.fn();

      textAction.changeTextStyle({ fontSize: 10 });

      expect(imageEditorMock.changeTextStyle).toHaveBeenCalledWith(10, { fontSize: 10 }, undefined);
    });
  });

  describe('maskAction', () => {
    let maskAction;

    beforeEach(() => {
      maskAction = actions.mask;
    });

    it('should be executed When the applyFilter action occurs', () => {
      imageEditorMock.activeObjectId = 10;
      imageEditorMock.applyFilter = jest.fn();
      jest.spyOn(imageEditorMock, 'applyFilter');

      maskAction.applyFilter();

      expect(imageEditorMock.applyFilter).toHaveBeenCalledWith('mask', { maskObjId: 10 });
    });
  });

  describe('drawAction', () => {
    let drawAction;

    beforeEach(() => {
      drawAction = actions.draw;
    });

    it('should be executed When the setDrawMode("free") action occurs', () => {
      imageEditorMock.startDrawingMode = jest.fn();
      drawAction.setDrawMode('free');

      expect(imageEditorMock.startDrawingMode).toHaveBeenCalledWith('FREE_DRAWING', undefined);
    });

    it('should be executed When the setColor() action occurs', () => {
      imageEditorMock.setBrush = jest.fn();
      drawAction.setColor('#000000');

      expect(imageEditorMock.setBrush).toBeCalledWith({ color: '#000000' });
    });
  });

  describe('iconAction', () => {
    let iconAction;

    beforeEach(() => {
      iconAction = actions.icon;
    });

    it('should run drawing mode when the add icon occurs', () => {
      const startDrawingModeSpy = jest.spyOn(imageEditorMock, 'startDrawingMode');
      const setDrawingIconSpy = jest.spyOn(imageEditorMock, 'setDrawingIcon');

      iconAction.addIcon('iconTypeA', '#fff');

      expect(startDrawingModeSpy).toHaveBeenCalledWith('ICON');
      expect(setDrawingIconSpy).toHaveBeenCalledWith('iconTypeA', '#fff');
    });

    it('should end hand mode via endHandMode only when zoomMode is hand', () => {
      const endHandModeSpy = jest.spyOn(imageEditorMock._graphics, 'endHandMode').mockImplementation(() => {});
      const getZoomModeSpy = jest.spyOn(imageEditorMock._graphics, 'getZoomMode');

      getZoomModeSpy.mockReturnValue('normal');
      iconAction.endHandMode();
      expect(endHandModeSpy).not.toHaveBeenCalled();

      getZoomModeSpy.mockReturnValue('hand');
      iconAction.endHandMode();
      expect(endHandModeSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('filterAction', () => {
    let filterAction;

    beforeEach(() => {
      filterAction = actions.filter;
    });

    it('should be executed When the type of applyFilter is false', () => {
      imageEditorMock.removeFilter = jest.fn();
      jest.spyOn(imageEditorMock, 'hasFilter').mockReturnValue(true);

      filterAction.applyFilter(false, {});

      expect(imageEditorMock.removeFilter).toHaveBeenCalled();
    });

    it('should be executed When the type of applyFilter is true', () => {
      imageEditorMock.applyFilter = jest.fn();

      filterAction.applyFilter(true, {});

      expect(imageEditorMock.applyFilter).toHaveBeenCalled();
    });
  });

  describe('mosaicAction', () => {
    let mosaicAction;

    beforeEach(() => {
      mosaicAction = actions.mosaic;
    });

    it('should set mosaic mode to rect', () => {
      const stopDrawingModeSpy = jest.spyOn(imageEditorMock, 'stopDrawingMode');
      const setDrawingShapeSpy = jest.spyOn(imageEditorMock, 'setDrawingShape');
      const startDrawingModeSpy = jest.spyOn(imageEditorMock, 'startDrawingMode');

      mosaicAction.setMosaicMode('rect', { size: 10, width: 20 });

      expect(stopDrawingModeSpy).toHaveBeenCalled();
      expect(setDrawingShapeSpy).toHaveBeenCalledWith('rect', {
        fill: {
          type: 'filter',
          filter: [{ pixelate: 10 }],
        },
        strokeWidth: 0,
        stroke: 'transparent',
      });
      expect(startDrawingModeSpy).toHaveBeenCalledWith('SHAPE');
    });

    it('should set mosaic size', () => {
      const setDrawingShapeSpy = jest.spyOn(imageEditorMock, 'setDrawingShape');

      mosaicAction.changeMosaicSize('rect', 15);

      expect(setDrawingShapeSpy).toHaveBeenCalledWith('rect', {
        fill: {
          type: 'filter',
          filter: [{ pixelate: 15 }],
        },
        strokeWidth: 0,
        stroke: 'transparent',
      });
    });

    it('should set brush width', () => {
      const setBrushSpy = jest.spyOn(imageEditorMock, 'setBrush');

      mosaicAction.changeMosaicBrushWidth(25);

      expect(setBrushSpy).toHaveBeenCalledWith({ width: 25 });
    });

    it('should set mosaic mode to brush', () => {
      const stopDrawingModeSpy = jest.spyOn(imageEditorMock, 'stopDrawingMode');
      const startDrawingModeSpy = jest.spyOn(imageEditorMock, 'startDrawingMode');

      mosaicAction.setMosaicMode('brush', { size: 10, width: 20 });

      expect(stopDrawingModeSpy).toHaveBeenCalled();
      expect(startDrawingModeSpy).toHaveBeenCalledWith('FREE_DRAWING');
    });
  });

  describe('lassoAction', () => {
    let lassoAction;

    beforeEach(() => {
      lassoAction = actions.lasso;
    });

    it('should update lasso mode options when the drawing mode is already lasso', () => {
      const lasso = imageEditorMock._graphics.getComponent('LASSO');

      lassoAction.setLassoMode('rectangular');
      lassoAction.setLassoMode('freehand');

      expect(lasso.getSelectType()).toBe('freehand');
    });
  });

  describe('commonAction', () => {
    it('should return to the getActions method must contain commonAction.', () => {
      [
        'shape',
        'crop',
        'flip',
        'rotate',
        'text',
        'mask',
        'draw',
        'icon',
        'filter',
        'mosaic',
        'lasso',
      ].forEach((submenu) => {
        expect(actions[submenu].modeChange).toBeDefined();
        expect(actions[submenu].deactivateAll).toBeDefined();
        expect(actions[submenu].changeSelectableAll).toBeDefined();
        expect(actions[submenu].discardSelection).toBeDefined();
        expect(actions[submenu].stopDrawingMode).toBeDefined();
      });
    });

    describe('modeChange()', () => {
      let commonAction;

      beforeEach(() => {
        commonAction = actions.main;
      });

      it('should be executed When the modeChange("text") action occurs', () => {
        const changeActivateModeSpy = jest.spyOn(imageEditorMock, '_changeActivateMode');

        commonAction.modeChange('text');

        expect(changeActivateModeSpy).toHaveBeenCalledWith('TEXT');
      });

      it('should be executed When the modeChange("crop") action occurs', () => {
        const startDrawingModeSpy = jest.spyOn(imageEditorMock, 'startDrawingMode');

        commonAction.modeChange('crop');

        expect(startDrawingModeSpy).toHaveBeenCalledWith('CROPPER');
      });

      it('should be executed When the modeChange("shape") action occurs', () => {
        const setDrawingShapeSpy = jest.spyOn(imageEditorMock, 'setDrawingShape');
        const changeActivateModeSpy = jest.spyOn(imageEditorMock, '_changeActivateMode');

        commonAction.modeChange('shape');

        expect(setDrawingShapeSpy).toHaveBeenCalled();
        expect(changeActivateModeSpy).toHaveBeenCalledWith('SHAPE');
      });
    });
  });

  describe('reAction', () => {
    let changeHelpButtonEnabledSpy;

    beforeEach(() => {
      imageEditorMock.setReAction();
      changeHelpButtonEnabledSpy = jest.spyOn(imageEditorMock.ui, 'changeHelpButtonEnabled');
    });

    describe('undoStackChanged', () => {
      it('should be true if the undo stack has a length greater than zero', () => {
        imageEditorMock.fire('undoStackChanged', 1);

        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'undo', true);
        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(2, 'reset', true);
      });

      it('should be false if the undo stack has a length of 0', () => {
        imageEditorMock.fire('undoStackChanged', 0);

        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'undo', false);
        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(2, 'reset', false);
      });
    });

    describe('redoStackChanged', () => {
      it('should be true if the redo stack is greater than 0 length', () => {
        imageEditorMock.fire('redoStackChanged', 1);

        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'redo', true);
      });

      it('should be false if the redo stack has a length of 0', () => {
        imageEditorMock.fire('redoStackChanged', 0);

        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'redo', false);
      });
    });

    describe('objectActivated', () => {
      it('should be enabled when objectActivated occurs', () => {
        imageEditorMock.fire('objectActivated', { id: 1 });

        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(1, 'delete', true);
        expect(changeHelpButtonEnabledSpy).toHaveBeenNthCalledWith(2, 'deleteAll', true);
      });

      it('should be enabled when objectActivated target is cropzone with a valid rect', () => {
        const changeApplyButtonStatusSpy = jest.spyOn(
          imageEditorMock.ui.crop,
          'changeApplyButtonStatus'
        );
        jest
          .spyOn(imageEditorMock, 'getCropzoneRect')
          .mockReturnValue({ left: 0, top: 0, width: 100, height: 100 });
        imageEditorMock.fire('objectActivated', { id: 1, type: 'cropzone' });

        expect(changeApplyButtonStatusSpy).toHaveBeenCalledWith(true);
      });

      it('should be disabled when objectActivated target is cropzone without a valid rect', () => {
        const changeApplyButtonStatusSpy = jest.spyOn(
          imageEditorMock.ui.crop,
          'changeApplyButtonStatus'
        );
        jest.spyOn(imageEditorMock, 'getCropzoneRect').mockReturnValue(null);
        imageEditorMock.fire('objectActivated', { id: 1, type: 'cropzone' });

        expect(changeApplyButtonStatusSpy).toHaveBeenCalledWith(false);
      });

      it('should be changed to shape if the target of objectActivated is shape and the existing menu is not shape', () => {
        imageEditorMock.ui.submenu = 'crop';
        imageEditorMock.ui.changeMenu = jest.fn();
        imageEditorMock.ui.shape.setShapeStatus = jest.fn();
        const setMaxStrokeValueSpy = jest.spyOn(imageEditorMock.ui.shape, 'setMaxStrokeValue');

        imageEditorMock.fire('objectActivated', { id: 1, type: 'circle' });

        expect(imageEditorMock.ui.changeMenu).toHaveBeenCalledWith('shape', false, false);
        expect(setMaxStrokeValueSpy).toHaveBeenCalled();
      });

      it('should stay in mosaic if the target of objectActivated is a mosaic shape', () => {
        imageEditorMock.ui.submenu = 'mosaic';
        imageEditorMock.ui.changeMenu = jest.fn();
        imageEditorMock.ui.shape.setShapeStatus = jest.fn();
        jest.spyOn(imageEditorMock.ui.shape, 'setMaxStrokeValue');
        jest.spyOn(imageEditorMock._graphics, 'getActiveObject').mockReturnValue({
          type: 'rect',
          _isMosaicShape: true,
        });

        imageEditorMock.fire('objectActivated', { id: 1, type: 'rect' });

        expect(imageEditorMock.ui.changeMenu).not.toHaveBeenCalledWith('shape', false, false);
        expect(imageEditorMock.ui.shape.setShapeStatus).not.toHaveBeenCalled();
        expect(imageEditorMock.ui.shape.setMaxStrokeValue).not.toHaveBeenCalled();
      });

      it('should stay in mosaic if the activated shape has a filter fill before it is marked', () => {
        imageEditorMock.ui.submenu = 'mosaic';
        imageEditorMock.ui.changeMenu = jest.fn();
        imageEditorMock.ui.shape.setShapeStatus = jest.fn();
        jest.spyOn(imageEditorMock.ui.shape, 'setMaxStrokeValue');
        jest.spyOn(imageEditorMock._graphics, 'getActiveObject').mockReturnValue({
          type: 'rect',
        });

        imageEditorMock.fire('objectActivated', {
          id: 1,
          type: 'rect',
          fill: {
            type: 'filter',
            filter: [{ pixelate: 10 }],
          },
        });

        expect(imageEditorMock.ui.changeMenu).not.toHaveBeenCalledWith('shape', false, false);
        expect(imageEditorMock.ui.shape.setShapeStatus).not.toHaveBeenCalled();
        expect(imageEditorMock.ui.shape.setMaxStrokeValue).not.toHaveBeenCalled();
      });

      it('should be changed to text if the target of objectActivated is text and the existing menu is not text', () => {
        imageEditorMock.ui.submenu = 'crop';
        imageEditorMock.ui.changeMenu = jest.fn();

        imageEditorMock.fire('objectActivated', { id: 1, type: 'i-text' });

        expect(imageEditorMock.ui.changeMenu).toHaveBeenCalledWith('text', false, false);
      });

      it('should be changed to icon if the target of objectActivated is icon and the existing menu is not icon', () => {
        imageEditorMock.ui.submenu = 'crop';
        imageEditorMock.ui.changeMenu = jest.fn();
        const setIconPickerColorSpy = jest.spyOn(imageEditorMock.ui.icon, 'setIconPickerColor');

        imageEditorMock.fire('objectActivated', { id: 1, type: 'icon' });

        expect(imageEditorMock.ui.changeMenu).toHaveBeenCalledWith('icon', false, false);
        expect(setIconPickerColorSpy).toHaveBeenCalled();
      });

      it('should stay in icon menu when activating non-icon objects during ICON drawing mode', () => {
        imageEditorMock.ui.submenu = 'icon';
        imageEditorMock.ui.changeMenu = jest.fn();
        jest.spyOn(imageEditorMock, 'getDrawingMode').mockReturnValue('ICON');

        imageEditorMock.fire('objectActivated', { id: 1, type: 'circle' });
        imageEditorMock.fire('objectActivated', { id: 2, type: 'i-text' });
        imageEditorMock.fire('objectActivated', { id: 3, type: 'path' });

        expect(imageEditorMock.ui.changeMenu).not.toHaveBeenCalled();
      });
    });

    describe('addObjectAfter', () => {
      it('should be changed to match the size of the added object when addObjectAfter occurs', () => {
        const setMaxStrokeValueSpy = jest.spyOn(imageEditorMock.ui.shape, 'setMaxStrokeValue');
        imageEditorMock.ui.shape.changeStandbyMode = jest.fn();

        imageEditorMock.fire('addObjectAfter', { type: 'circle', width: 100, height: 200 });

        expect(setMaxStrokeValueSpy).toHaveBeenCalledWith(100);
        expect(imageEditorMock.ui.shape.changeStandbyMode).toHaveBeenCalled();
      });

      it('should mark the real fabric object when a mosaic shape is added', () => {
        const fabricObject = { type: 'rect' };
        imageEditorMock.ui.submenu = 'mosaic';
        jest.spyOn(imageEditorMock._graphics, 'getObject').mockReturnValue(fabricObject);
        jest.spyOn(imageEditorMock.ui.shape, 'setMaxStrokeValue');

        imageEditorMock.fire('addObjectAfter', { id: 1, type: 'rect', width: 100, height: 200 });

        expect(fabricObject._isMosaicShape).toBe(true);
        expect(imageEditorMock.ui.shape.setMaxStrokeValue).not.toHaveBeenCalled();
      });
    });

    describe('objectScaled', () => {
      it('should be changed if objectScaled occurs on an object of type text', () => {
        imageEditorMock.ui.text.fontSize = 0;

        imageEditorMock.fire('objectScaled', { type: 'i-text', fontSize: 20 });

        expect(imageEditorMock.ui.text.fontSize).toBe(20);
      });

      it('should be changed if objectScaled is for a shape type object and strokeValue is greater than the size of the object', () => {
        jest.spyOn(imageEditorMock.ui.shape, 'getStrokeValue').mockReturnValue(20);
        const setStrokeValueSpy = jest.spyOn(imageEditorMock.ui.shape, 'setStrokeValue');

        imageEditorMock.fire('objectScaled', { type: 'rect', width: 10, height: 10 });

        expect(setStrokeValueSpy).toHaveBeenCalledWith(10);
      });
    });

    describe('selectionCleared', () => {
      it('should be closed if selectionCleared occurs in the text menu state', () => {
        imageEditorMock.ui.submenu = 'text';
        const changeCursorSpy = jest.spyOn(imageEditorMock, 'changeCursor');

        imageEditorMock.fire('selectionCleared');

        expect(changeCursorSpy).toHaveBeenCalledWith('text');
      });

      it('should keep lasso drawing mode when selectionCleared occurs in the lasso menu state', () => {
        imageEditorMock.ui.submenu = 'lasso';
        const stopDrawingModeSpy = jest.spyOn(imageEditorMock, 'stopDrawingMode');

        imageEditorMock.fire('selectionCleared');

        expect(stopDrawingModeSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('drawAction arrow rendering', () => {
    it('appends start and end arrow segments for double-arrow free drawing paths', () => {
      const canvas = imageEditorMock._graphics.getCanvas();
      imageEditorMock.ui.draw.arrowType = 'double';

      actions.draw.setDrawMode('free', { width: 10, color: '#ff0000' });
      const pathObj = new fabric.Path('M 0 0 L 100 0', { strokeWidth: 10 });
      canvas.fire('path:created', { path: pathObj });

      // 原始 2 段 + 头部箭头 3 段 + 尾部箭头 3 段 = 8 段
      expect(pathObj.path.length).toBe(8);
    });

    it('attaches arrow listeners only once across repeated setDrawMode calls', () => {
      const canvas = imageEditorMock._graphics.getCanvas();
      const onSpy = jest.spyOn(canvas, 'on');

      actions.draw.setDrawMode('free', { width: 5, color: '#000' });
      actions.draw.setDrawMode('line', { width: 5, color: '#000' });

      const pathCreatedCalls = onSpy.mock.calls.filter(([evt]) => evt === 'path:created');
      const objectAddedCalls = onSpy.mock.calls.filter(([evt]) => evt === 'object:added');

      expect(pathCreatedCalls).toHaveLength(1);
      expect(objectAddedCalls).toHaveLength(1);
    });

    it('decorates fabric.Line _render with arrow head when arrowType is single', () => {
      const canvas = imageEditorMock._graphics.getCanvas();
      imageEditorMock.ui.draw.arrowType = 'single';
      actions.draw.setDrawMode('line', { width: 4, color: '#112233' });

      const line = new fabric.Line([0, 0, 100, 0], { strokeWidth: 4, stroke: '#112233' });
      canvas.fire('object:added', { target: line });

      expect(line._arrowProcessed).toBe(true);

      const ctx = {
        save: jest.fn(),
        restore: jest.fn(),
        beginPath: jest.fn(),
        moveTo: jest.fn(),
        lineTo: jest.fn(),
        stroke: jest.fn(),
      };
      line._render(ctx);

      expect(ctx.moveTo).toHaveBeenCalled();
      expect(ctx.lineTo).toHaveBeenCalled();
      expect(ctx.stroke).toHaveBeenCalled();
    });
  });

  describe('layerAction', () => {
    it('toggles layer visibility and discards active selection when hiding', async () => {
      imageEditorMock.ui.activeMenuEvent();
      const canvas = imageEditorMock._graphics.getCanvas();
      const rect = new fabric.Rect({ width: 40, height: 40 });
      imageEditorMock._graphics.add(rect);
      imageEditorMock._graphics.createObjectProperties(rect);
      canvas.setActiveObject(rect);

      await actions.layer.setLayerVisibility(rect.id, false);

      expect(rect.visible).toBe(false);
      expect(canvas.getActiveObject()).toBeNull();
    });

    it('locks and unlocks regular object layers', async () => {
      imageEditorMock.ui.activeMenuEvent();
      const canvas = imageEditorMock._graphics.getCanvas();
      const rect = new fabric.Rect({ width: 40, height: 40 });
      imageEditorMock._graphics.add(rect);
      imageEditorMock._graphics.createObjectProperties(rect);
      canvas.setActiveObject(rect);

      await actions.layer.setLayerLock(rect.id, true);
      expect(rect.selectable).toBe(false);
      expect(rect.__isLayerLocked).toBe(true);
      expect(canvas.getActiveObject()).toBeNull();

      await actions.layer.setLayerLock(rect.id, false);
      expect(rect.selectable).toBe(true);
      expect(rect.__isLayerLocked).toBe(false);
    });

    it('unlocks background image into a regular selectable layer', async () => {
      const canvas = imageEditorMock._graphics.getCanvas();
      const bgImg = new fabric.Image(null, { width: 200, height: 150 });
      canvas.backgroundImage = bgImg;
      imageEditorMock._graphics.setCanvasImage('bg', bgImg);

      await actions.layer.setLayerLock('background', false);

      expect(canvas.backgroundImage).toBeNull();
      expect(canvas.getObjects()).toContain(bgImg);
      expect(bgImg.selectable).toBe(true);
    });

    it('renames background and object layers', async () => {
      const rect = new fabric.Rect({ width: 30, height: 30 });
      imageEditorMock._graphics.add(rect);
      imageEditorMock._graphics.createObjectProperties(rect);

      await actions.layer.renameLayer(rect.id, 'My Rect');
      await actions.layer.renameLayer('background', 'Base');

      expect(rect.layerName).toBe('My Rect');
      expect(mockImage.layerName).toBe('Base');
    });
  });
});
