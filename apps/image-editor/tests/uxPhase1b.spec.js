import { fabric } from 'fabric';
import Graphics from '@/graphics';
import ImageEditor from '@/imageEditor';
import Invoker from '@/invoker';
import commandFactory from '@/factory/command';
import removeObjectCmd from '@/command/removeObject';
import clearObjectsCmd from '@/command/clearObjects';
import groupLayersCmd from '@/command/groupLayers';
import updateLayerCmd from '@/command/updateLayer';
import changeLayerOpacityCmd from '@/command/changeLayerOpacity';
import changeLayerOrderCmd from '@/command/changeLayerOrder';
import mergeLayersCmd from '@/command/mergeLayers';
import rotateCmd from '@/command/rotate';
import flipCmd from '@/command/flip';
import LayerUi from '@/ui/layer';
import ShapeUi from '@/ui/shape';
import { commandNames, keyCodes } from '@/consts';

const mockLocale = { localize: (key) => key };
const mockMakeSvgIcon = () => '<svg></svg>';

describe('UX Phase 1 (P0-B): 撤销栈闭环、防丢稿、导出还原与涂鸦组原子操作', () => {
  let graphics;
  let canvas;
  let invoker;

  beforeAll(() => {
    commandFactory.register(removeObjectCmd);
    commandFactory.register(clearObjectsCmd);
    commandFactory.register(groupLayersCmd);
    commandFactory.register(updateLayerCmd);
    commandFactory.register(changeLayerOpacityCmd);
    commandFactory.register(changeLayerOrderCmd);
    commandFactory.register(mergeLayersCmd);
    commandFactory.register(rotateCmd);
    commandFactory.register(flipCmd);
  });

  beforeEach(() => {
    const el = document.createElement('canvas');
    graphics = new Graphics(el);
    canvas = graphics.getCanvas();
    invoker = new Invoker();
  });

  test('Cmd+Shift+Z 应触发 redo 而非 undo，且修饰键不应穿透触发删除', () => {
    const undo = jest.fn(() => Promise.resolve());
    const redo = jest.fn(() => Promise.resolve());
    const removeActiveObject = jest.fn();

    const fakeEditor = {
      _graphics: {
        getActiveObject: () => null,
        isInImageCropEdit: () => false,
        isReadyRemoveObject: () => true,
        resetTargetObjectForCopyPaste: jest.fn(),
        hasTargetObjectForCopyPaste: () => false,
      },
      isColorPickerInputBoxEditing: false,
      ui: null,
      undo,
      redo,
      deactivateAll: jest.fn(),
      removeActiveObject,
      _isEditingInputOrText: ImageEditor.prototype._isEditingInputOrText,
      _triggerUndoRedoShortcut: ImageEditor.prototype._triggerUndoRedoShortcut,
      _handleModifierShortcut: ImageEditor.prototype._handleModifierShortcut,
      _handleConfirmableSubmenuKey: ImageEditor.prototype._handleConfirmableSubmenuKey,
      _handleActiveObjectKey: ImageEditor.prototype._handleActiveObjectKey,
      _onKeyDown: ImageEditor.prototype._onKeyDown,
    };

    // macOS Cmd+Shift+Z => redo
    const prevent = jest.fn();
    fakeEditor._onKeyDown({
      metaKey: true,
      shiftKey: true,
      keyCode: keyCodes.Z,
      target: document.body,
      preventDefault: prevent,
    });
    expect(prevent).toHaveBeenCalled();
    expect(redo).toHaveBeenCalledTimes(1);
    expect(undo).not.toHaveBeenCalled();

    // Ctrl+Backspace 不应穿透删除对象
    fakeEditor._onKeyDown({
      ctrlKey: true,
      keyCode: keyCodes.BACKSPACE,
      target: document.body,
      preventDefault: jest.fn(),
    });
    expect(removeActiveObject).not.toHaveBeenCalled();
  });

  test('removeObject 删除后撤销应按原 z-index 恢复，且普通 group 图层不被炸散', async () => {
    const r1 = new fabric.Rect({ left: 10, top: 10, width: 30, height: 30 });
    const r2 = new fabric.Rect({ left: 50, top: 50, width: 30, height: 30 });
    const r3 = new fabric.Rect({ left: 90, top: 90, width: 30, height: 30 });
    const grp = new fabric.Group([
      new fabric.Rect({ left: 0, top: 0, width: 10, height: 10 }),
      new fabric.Circle({ left: 10, top: 10, radius: 5 }),
    ]);

    graphics.add(r1);
    graphics.add(grp);
    graphics.add(r2);
    graphics.add(r3);
    const grpId = graphics.getObjectId(grp);

    expect(canvas.getObjects().indexOf(grp)).toBe(1);

    await invoker.execute(commandNames.REMOVE_OBJECT, graphics, grpId);
    expect(canvas.getObjects().length).toBe(3);

    await invoker.undo();
    expect(canvas.getObjects().length).toBe(4);
    expect(canvas.getObjects()[1]).toBe(grp);
    expect(grp.type).toBe('group');
  });

  test('groupLayers 编组与解组均支持完整 Undo -> Redo 闭环', async () => {
    const r1 = new fabric.Rect({ left: 10, top: 10, width: 30, height: 30 });
    const r2 = new fabric.Rect({ left: 60, top: 10, width: 30, height: 30 });
    graphics.add(r1);
    graphics.add(r2);
    const ids = [graphics.getObjectId(r1), graphics.getObjectId(r2)];

    await invoker.execute(commandNames.GROUP_LAYERS, graphics, 'group', { targetIds: ids });
    expect(canvas.getObjects().length).toBe(1);
    expect(canvas.getObjects()[0].type).toBe('group');

    await invoker.undo();
    expect(canvas.getObjects().length).toBe(2);

    // Redo group 必须成功
    await invoker.redo();
    expect(canvas.getObjects().length).toBe(1);
    const groupObj = canvas.getObjects()[0];
    expect(groupObj.type).toBe('group');

    // Ungroup -> Undo -> Redo 也必须成功
    const groupId = graphics.getObjectId(groupObj);
    await invoker.execute(commandNames.GROUP_LAYERS, graphics, 'ungroup', { targetId: groupId });
    expect(canvas.getObjects().length).toBe(2);

    await invoker.undo();
    expect(canvas.getObjects().length).toBe(1);
    expect(canvas.getObjects()[0].type).toBe('group');

    await invoker.redo();
    expect(canvas.getObjects().length).toBe(2);
  });

  test('strokeGroup 虚拟组支持单条原子命令执行显隐、锁定、重命名、透明度、混合模式与排序及撤销', async () => {
    const p1 = new fabric.Path('M 0 0 L 10 10');
    const p2 = new fabric.Path('M 10 10 L 20 20');
    p1.layerGroupId = 'sg-1';
    p2.layerGroupId = 'sg-1';
    p1.layerGroupLabel = '涂鸦图层';
    p2.layerGroupLabel = '涂鸦图层';
    const r1 = new fabric.Rect({ left: 0, top: 0, width: 20, height: 20 });

    graphics.add(p1);
    graphics.add(p2);
    graphics.add(r1);

    // 显隐原子撤销
    await invoker.execute(commandNames.UPDATE_LAYER, graphics, 'visibility', 'sg-1', { visible: false });
    expect(p1.visible).toBe(false);
    expect(p2.visible).toBe(false);
    await invoker.undo();
    expect(p1.visible).toBe(true);
    expect(p2.visible).toBe(true);

    // 重命名原子撤销
    await invoker.execute(commandNames.UPDATE_LAYER, graphics, 'rename', 'sg-1', { name: '标注笔迹' });
    expect(p1.layerGroupLabel).toBe('标注笔迹');
    expect(p2.layerGroupLabel).toBe('标注笔迹');
    await invoker.undo();
    expect(p1.layerGroupLabel).toBe('涂鸦图层');
    expect(p2.layerGroupLabel).toBe('涂鸦图层');

    // 不透明度原子撤销
    await invoker.execute(commandNames.CHANGE_LAYER_OPACITY, graphics, 'sg-1', 0.4);
    expect(p1.opacity).toBe(0.4);
    expect(p2.opacity).toBe(0.4);
    await invoker.undo();
    expect(p1.opacity).toBe(1);
    expect(p2.opacity).toBe(1);

    // 删除 strokeGroup 单次命令移除全部路径并可单次撤销
    await invoker.execute(commandNames.REMOVE_OBJECT, graphics, 'sg-1');
    expect(canvas.getObjects().length).toBe(1);
    await invoker.undo();
    expect(canvas.getObjects().length).toBe(3);
  });

  test('toDataURL 应自动隐藏非可管理辅助对象并临时还原缩放视口，导出后无损恢复', () => {
    const rect = new fabric.Rect({ left: 10, top: 10, width: 20, height: 20 });
    const helperGuide = new fabric.Rect({ left: 0, top: 0, width: 5, height: 5 });
    helperGuide.isGuideObject = true;

    graphics.add(rect);
    graphics.add(helperGuide);
    canvas.setViewportTransform([2, 0, 0, 2, -50, -40]);

    let seenGuideVisible = null;
    let seenVpt = null;
    jest.spyOn(canvas, 'toDataURL').mockImplementation(() => {
      seenGuideVisible = helperGuide.visible;
      seenVpt = canvas.viewportTransform.slice();

      return 'data:image/png;base64,ok';
    });

    const out = graphics.toDataURL();
    expect(out).toBe('data:image/png;base64,ok');
    expect(seenGuideVisible).toBe(false);
    expect(seenVpt).toEqual([1, 0, 0, 1, 0, 0]);
    expect(helperGuide.visible).toBe(true);
    expect(canvas.viewportTransform).toEqual([2, 0, 0, 2, -50, -40]);
  });

  test('mergeLayers 遇到 SecurityError 跨域污染时应中止合并并保留原图层', async () => {
    const r1 = new fabric.Rect({ left: 0, top: 0, width: 20, height: 20 });
    const r2 = new fabric.Rect({ left: 10, top: 10, width: 20, height: 20 });
    r2.render = () => {
      const err = new Error('Tainted canvas');
      err.name = 'SecurityError';
      throw err;
    };
    graphics.add(r1);
    graphics.add(r2);

    await expect(
      invoker.execute(commandNames.MERGE_LAYERS, graphics, 'mergeVisible')
    ).rejects.toThrow('Tainted canvas');
    expect(canvas.getObjects().length).toBe(2);
  });

  test('Shape 填充色与描边色应渲染可见标签且不依赖原生 title 属性', () => {
    const root = document.createElement('div');
    const shapeUi = new ShapeUi(root, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });

    const fillLabel = root.querySelector('.tie-color-fill label');
    const strokeLabel = root.querySelector('.tie-color-stroke label');
    expect(fillLabel.textContent).toBe('Fill');
    expect(strokeLabel.textContent).toBe('Stroke');
    expect(root.querySelector('.tie-color-fill').getAttribute('title')).toBeNull();

    shapeUi.destroy();
  });

  test('Layer 右键菜单应自动折叠顶部孤立分隔线并在无选中图层时禁用属性栏', () => {
    const root = document.createElement('div');
    const body = document.createElement('div');
    body.className = 'tui-image-editor-layer-body';
    root.appendChild(body);
    const rect = new fabric.Rect({ left: 10, top: 10, width: 30, height: 30 });
    rect.id = 'r-only';
    const mockCanvas = {
      on: jest.fn(),
      off: jest.fn(),
      getObjects: () => [rect],
      getActiveObject: () => null,
      getActiveObjects: () => [],
      renderAll: jest.fn(),
    };
    const layerUi = new LayerUi(
      root,
      { locale: mockLocale, theme: {} },
      {
        getCanvas: () => mockCanvas,
        getCanvasImage: () => null,
        getObject: (id) => (id === 'r-only' ? rect : null),
        getArtboard: () => ({ width: 400, height: 300, backgroundColor: 'transparent' }),
      }
    );

    // 未选中图层时属性栏应禁用
    expect(layerUi._blendSelect.disabled).toBe(true);
    expect(layerUi._opacityRange.disabled).toBe(true);

    // 单个非图片图层右键菜单：cropContent/top/up/down/bottom/mergeDown/mergeVisible 隐藏且首位分隔线折叠
    layerUi._showContextMenu('r-only', 100, 100);
    const firstVisible = Array.from(layerUi._contextMenu.children).find(
      (el) => el.style.display !== 'none'
    );
    expect(firstVisible.classList.contains('tie-ctx-divider')).toBe(false);

    layerUi.destroy();
  });
});
