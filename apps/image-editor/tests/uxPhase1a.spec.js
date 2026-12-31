import Panel from '@/ui/panelMenu';
import Lasso from '@/ui/lasso';
import TextUi from '@/ui/text';
import TextComponent from '@/component/text';
import FilterUi from '@/ui/filter';
import Zoom from '@/component/zoom';
import LayerUi from '@/ui/layer';
import ImageEditor from '@/imageEditor';
import { eventNames, keyCodes } from '@/consts';

const mockLocale = { localize: (key) => key };
const mockMakeSvgIcon = () => '<svg></svg>';

describe('UX Phase 1 (P0-A): 交互假死、快捷键与状态止血修复', () => {
  test('consts.js 应定义 ARTBOARD_CHANGED 事件和 ESCAPE 键码', () => {
    expect(eventNames.ARTBOARD_CHANGED).toBe('artboardChanged');
    expect(keyCodes.ESCAPE).toBe(27);
  });

  test('Panel.deleteListItemElement 应精确删除 [start, end) 区间不越界', () => {
    const container = document.createElement('div');
    const panel = new Panel(container, { name: 'history' });
    ['A', 'B', 'C', 'D'].forEach((label) => {
      panel.pushListItemElement(panel.makeListItemElement(`<span>${label}</span>`));
    });

    panel.deleteListItemElement(1, 3);

    expect(panel.getListLength()).toBe(2);
    expect(panel.listElement.children.length).toBe(2);
    expect(panel.items[0].textContent).toBe('A');
    expect(panel.items[1].textContent).toBe('D');
  });

  test('Lasso 二次点击已激活按钮应退回待机态且可再次点击激活', () => {
    const root = document.createElement('div');
    const lasso = new Lasso(root, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const actions = {
      discardSelection: jest.fn(),
      setLassoMode: jest.fn(),
      stopDrawingMode: jest.fn(),
    };
    lasso.addEvent(actions);

    const rectBtn = root.querySelector('.tie-lasso-select-button .rectangular .tui-image-editor-button');
    rectBtn.click();
    expect(lasso.type).toBe('rectangular');
    expect(rectBtn.classList.contains('active')).toBe(true);

    // 二次点击应退出待机态而非卡死
    rectBtn.click();
    expect(lasso.type).toBeNull();
    expect(rectBtn.classList.contains('active')).toBe(false);
    expect(actions.stopDrawingMode).toHaveBeenCalled();

    // 第三次点击应能重新激活
    rectBtn.click();
    expect(lasso.type).toBe('rectangular');
    expect(rectBtn.classList.contains('active')).toBe(true);

    lasso.destroy();
  });

  test('Text UI 对齐按钮初始即高亮左对齐，二次点击保持高亮不熄灭', () => {
    const root = document.createElement('div');
    const textUi = new TextUi(root, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const actions = {
      changeTextStyle: jest.fn(),
      stopDrawingMode: jest.fn(),
      modeChange: jest.fn(),
    };
    textUi.addEvent(actions);

    const alignGroup = root.querySelector('.tie-text-align-button');
    expect(alignGroup.classList.contains('tie-text-align-left')).toBe(true);

    const leftBtn = alignGroup.querySelector('.left');
    leftBtn.click();
    expect(alignGroup.classList.contains('tie-text-align-left')).toBe(true);
    expect(actions.changeTextStyle).not.toHaveBeenCalled();

    const centerBtn = alignGroup.querySelector('.center');
    centerBtn.click();
    expect(alignGroup.classList.contains('tie-text-align-center')).toBe(true);
    expect(alignGroup.classList.contains('tie-text-align-left')).toBe(false);

    // 再次点击居中应保持高亮
    centerBtn.click();
    expect(alignGroup.classList.contains('tie-text-align-center')).toBe(true);

    textUi.destroy();
  });

  test('TextComponent.setStyle 重复设置相同颜色或对齐不应被重置为默认黑色/左对齐', async () => {
    const mockCanvas = { renderAll: jest.fn() };
    const mockGraphics = { getCanvas: () => mockCanvas };
    const comp = new TextComponent(mockGraphics);
    const activeObj = {
      fill: '#ff0000',
      textAlign: 'center',
      fontWeight: 'bold',
      set: jest.fn(function (props) {
        Object.assign(this, props);
      }),
    };

    await comp.setStyle(activeObj, { fill: '#ff0000', textAlign: 'center' });
    expect(activeObj.fill).toBe('#ff0000');
    expect(activeObj.textAlign).toBe('center');

    // 粗体等布尔开关仍应支持再次点击切换关闭
    await comp.setStyle(activeObj, { fontWeight: 'bold' });
    expect(activeObj.fontWeight).toBe('normal');
  });

  test('Filter UI 应对 diff/subtract/screen 等 blendColor 模式安全映射并恢复 blendType', () => {
    const root = document.createElement('div');
    const filterUi = new FilterUi(root, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    filterUi.addEvent({ applyFilter: jest.fn() });

    expect(() => {
      filterUi.setFilterState({
        type: 'blendColor',
        action: 'add',
        options: { mode: 'diff', color: '#123456' },
      });
    }).not.toThrow();
    expect(filterUi.checkedMap.blend.checked).toBe(true);
    expect(filterUi._els.blendType.value).toBe('diff');

    expect(() => {
      filterUi.setFilterState({
        type: 'blendColor',
        action: 'remove',
        options: { mode: 'screen', color: '#123456' },
      });
    }).not.toThrow();
    expect(filterUi.checkedMap.blend.checked).toBe(false);

    filterUi.destroy();
  });

  test('Layer 内联重命名按 Esc 不应提交改动，Enter 不重复提交，strokeGroup 不带数量后缀，底图禁止重命名', () => {
    const root = document.createElement('div');
    const body = document.createElement('div');
    body.className = 'tui-image-editor-layer-body';
    root.appendChild(body);
    const renameLayer = jest.fn();
    const mockCanvas = {
      on: jest.fn(),
      off: jest.fn(),
      getObjects: () => [
        {
          id: 's1',
          type: 'path',
          layerGroupId: 'grp-1',
          layerGroupLabel: '涂鸦图层',
          visible: true,
          selectable: true,
        },
        {
          id: 's2',
          type: 'path',
          layerGroupId: 'grp-1',
          layerGroupLabel: '涂鸦图层',
          visible: true,
          selectable: true,
        },
      ],
      getActiveObject: () => null,
      getActiveObjects: () => [],
      renderAll: jest.fn(),
    };
    const layerUi = new LayerUi(
      root,
      {
        locale: mockLocale,
        theme: {},
      },
      {
        getCanvas: () => mockCanvas,
        getCanvasImage: () => ({ id: 'bg', type: 'image', visible: true }),
        getArtboard: () => ({ width: 800, height: 600, backgroundColor: 'transparent' }),
        renameLayer,
      }
    );

    // 底图不可重命名
    const bgName = root.querySelector('[data-id="background"] .tie-layer-item-name');
    bgName.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(root.querySelector('.tie-layer-rename-input')).toBeNull();

    // strokeGroup 双击不含 (2) 后缀，按 Esc 取消不调用 renameLayer
    const nameEl = root.querySelector('[data-id="grp-1"] .tie-layer-item-name');
    nameEl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const input = root.querySelector('.tie-layer-rename-input');
    expect(input).not.toBeNull();
    expect(input.value).toBe('涂鸦图层');

    input.value = '不应保存的名字';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    input.dispatchEvent(new FocusEvent('blur'));
    expect(renameLayer).not.toHaveBeenCalled();

    // Enter 只提交一次（即使后续触发 blur）
    const nameEl2 = root.querySelector('[data-id="grp-1"] .tie-layer-item-name');
    nameEl2.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const input2 = root.querySelector('.tie-layer-rename-input');
    input2.value = '新名称';
    input2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input2.dispatchEvent(new FocusEvent('blur'));
    expect(renameLayer).toHaveBeenCalledTimes(1);
    expect(renameLayer).toHaveBeenCalledWith('grp-1', '新名称');

    layerUi.destroy();
  });

  test('Zoom Space-Pan 应忽略表单输入框、阻止页面滚动，且仅在 withSpace 为真时退出抓手', () => {
    const listeners = {};
    const canvas = {
      on: jest.fn((evt, fn) => {
        listeners[evt] = fn;
      }),
      off: jest.fn(),
      getActiveObject: jest.fn(() => null),
      discardActiveObject: jest.fn(),
      fire: jest.fn(),
      forEachObject: jest.fn(),
      remove: jest.fn(),
      renderAll: jest.fn(),
      selection: true,
      defaultCursor: 'auto',
    };
    const graphics = {
      getCanvas: () => canvas,
      on: jest.fn(),
      off: jest.fn(),
      getDrawingMode: () => 'NORMAL',
      suspendDrawingMode: jest.fn(),
      restoreDrawingMode: jest.fn(),
      suspendObjectsInteraction: jest.fn(),
      restoreObjectsInteraction: jest.fn(),
    };

    const zoom = new Zoom(graphics);
    const startSpy = jest.spyOn(zoom, 'startHandMode');
    const endSpy = jest.spyOn(zoom, 'endHandMode');

    // 在 INPUT 中按空格不启动抓手
    const input = document.createElement('input');
    zoom._startHandModeWithSpaceBar({ keyCode: keyCodes.SPACE, target: input, preventDefault: jest.fn() });
    expect(startSpy).not.toHaveBeenCalled();

    // 在 SELECT 中按空格不启动抓手
    const select = document.createElement('select');
    zoom._startHandModeWithSpaceBar({ keyCode: keyCodes.SPACE, target: select, preventDefault: jest.fn() });
    expect(startSpy).not.toHaveBeenCalled();

    // 未通过空格进入抓手时，松开空格不调用 endHandMode
    zoom._endHandModeWithSpaceBar({ keyCode: keyCodes.SPACE });
    expect(endSpy).not.toHaveBeenCalled();

    // 正常按空格启动并阻止默认滚动
    const preventDefault = jest.fn();
    zoom._startHandModeWithSpaceBar({ keyCode: keyCodes.SPACE, target: document.body, preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(startSpy).toHaveBeenCalledTimes(1);

    // 文本退出事件应复位 isTextEditing
    zoom.isTextEditing = true;
    listeners['text:editing:exited']();
    expect(zoom.isTextEditing).toBe(false);

    zoom.destroy();
  });

  test('ImageEditor 键盘事件应排除 SELECT，且在裁剪/调整尺寸/压缩菜单下支持 Enter/Esc', () => {
    const applyClick = jest.fn();
    const cancelClick = jest.fn();
    const applyBtn = document.createElement('div');
    applyBtn.classList.add('active');
    applyBtn.addEventListener('click', applyClick);
    const cancelBtn = document.createElement('div');
    cancelBtn.addEventListener('click', cancelClick);

    const fakeEditor = {
      _graphics: {
        getActiveObject: () => null,
        isInImageCropEdit: () => false,
        isReadyRemoveObject: () => false,
      },
      isColorPickerInputBoxEditing: false,
      ui: {
        submenu: 'crop',
        crop: { _els: { apply: applyBtn, cancel: cancelBtn } },
      },
      _isEditingInputOrText: ImageEditor.prototype._isEditingInputOrText,
      _handleConfirmableSubmenuKey: ImageEditor.prototype._handleConfirmableSubmenuKey,
      _handleModifierShortcut: jest.fn(),
      _handleActiveObjectKey: jest.fn(),
      _onKeyDown: ImageEditor.prototype._onKeyDown,
    };

    // SELECT 聚焦时应被视为输入态，忽略快捷键
    const select = document.createElement('select');
    expect(fakeEditor._isEditingInputOrText(select)).toBe(true);

    // 裁剪激活时按 Enter 触发应用，按 Esc 触发取消
    const preventEnter = jest.fn();
    fakeEditor._onKeyDown({ keyCode: keyCodes.ENTER, target: document.body, preventDefault: preventEnter });
    expect(preventEnter).toHaveBeenCalled();
    expect(applyClick).toHaveBeenCalledTimes(1);

    const preventEsc = jest.fn();
    fakeEditor._onKeyDown({ keyCode: keyCodes.ESCAPE, target: document.body, preventDefault: preventEsc });
    expect(preventEsc).toHaveBeenCalled();
    expect(cancelClick).toHaveBeenCalledTimes(1);
  });
});
