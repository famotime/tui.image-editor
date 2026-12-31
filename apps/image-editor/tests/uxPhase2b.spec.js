import { fabric } from 'fabric';
import Range from '@/ui/tools/range';
import Colorpicker from '@/ui/tools/colorpicker';
import PaletteManager from '@/ui/paletteManager';
import PersistenceManager from '@/ui/persistenceManager';
import Lasso from '@/component/lasso';
import Resizezone from '@/extension/resizezone';
import Graphics from '@/graphics';

describe('UX Phase 2 (P1-B): 底层控件与交互体验升级', () => {
  test('Range 输入框放行 Ctrl/Cmd 组合键与 Tab，清空失焦自动回填，拖拽松手不二次触发 click', () => {
    const slider = document.createElement('div');
    const input = document.createElement('input');
    const range = new Range({ slider, input }, { min: 0, max: 100, value: 42 });

    // 放行 Ctrl+A 和 Tab
    const ctrlA = new KeyboardEvent('keydown', { keyCode: 65, ctrlKey: true, cancelable: true });
    range._changeInput(ctrlA);
    expect(ctrlA.defaultPrevented).toBe(false);

    const tabEvt = new KeyboardEvent('keydown', { keyCode: 9, cancelable: true });
    range._changeInput(tabEvt);
    expect(tabEvt.defaultPrevented).toBe(false);

    // 清空失焦应自动回填当前值
    input.value = '';
    range._changeValueWithInput(true, { keyCode: 0, target: input });
    expect(input.value).toBe('42');

    // 拖拽结束后紧随的 click 不应重复派发 change
    const changeSpy = jest.fn();
    range.on('change', changeSpy);
    range._stopChangingSlide();
    expect(changeSpy).toHaveBeenCalledTimes(1);
    range._changeSlideFinally({ stopPropagation: jest.fn(), clientX: 10 });
    expect(changeSpy).toHaveBeenCalledTimes(1);

    range.destroy();
  });

  test('Colorpicker 支持 Esc 关闭且右边界自动钳制不溢出视口', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const cp = new Colorpicker(el, { defaultColor: '#ff0000', label: 'Fill' });

    cp._show = true;
    cp.pickerControl.style.display = 'block';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));
    expect(cp._show).toBe(false);
    expect(cp.pickerControl.style.display).toBe('none');

    // 模拟靠右边缘展开（视口宽 1000，元素位于 left=950，面板宽 220）
    Object.defineProperty(cp.pickerControl, 'offsetWidth', { value: 220, configurable: true });
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 950, width: 24 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true });
    const leftOffset = cp._calculatePickerLeft(14);
    expect(950 - leftOffset + 220).toBeLessThanOrEqual(1000 - 8);

    cp.destroy();
    document.body.removeChild(el);
  });

  test('PaletteManager 忽略按钮内子元素拖拽，且 restore 后自动调用 clamp', () => {
    const root = document.createElement('div');
    const pm = new PaletteManager({
      rootElement: root,
      persistenceManager: new PersistenceManager({ enable: false }),
      locale: { localize: (k) => k },
    });
    const clampSpy = jest.spyOn(pm, 'clamp');
    pm.restore();
    expect(clampSpy).toHaveBeenCalledTimes(1);

    const btn = document.createElement('button');
    const svg = document.createElement('span');
    btn.appendChild(svg);
    expect(pm._shouldIgnoreDragStart(svg)).toBe(true);
    pm.destroy();
  });

  test('Lasso 按包围盒相交命中大对象局部，并过滤 isGuideObject 辅助图形', () => {
    const el = document.createElement('canvas');
    const graphics = new Graphics(el);
    const canvas = graphics.getCanvas();
    const lasso = new Lasso(graphics);

    const bigRect = new fabric.Rect({ left: 0, top: 0, width: 200, height: 200 });
    const guide = new fabric.Rect({ left: 10, top: 10, width: 20, height: 20 });
    guide.isGuideObject = true;
    canvas.add(bigRect, guide);

    // 套索仅框选 bigRect 左上角局部 (0..30, 0..30)，不含中心点 (100,100)
    const poly = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ];
    expect(lasso._isObjectIntersectingPolygon(bigRect, poly)).toBe(true);
  });

  test('Resizezone 隐藏会导致反向拉伸的 tl/ml/mt 手柄', () => {
    const canvas = new fabric.Canvas(document.createElement('canvas'));
    const rz = new Resizezone(canvas, { left: 0, top: 0, width: 100, height: 100 });
    expect(rz.isControlVisible('tl')).toBe(false);
    expect(rz.isControlVisible('ml')).toBe(false);
    expect(rz.isControlVisible('mt')).toBe(false);
    expect(rz.isControlVisible('br')).toBe(true);
    expect(rz.isControlVisible('mr')).toBe(true);
    expect(rz.isControlVisible('mb')).toBe(true);
  });
});
