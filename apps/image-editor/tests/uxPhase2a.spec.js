import { fabric } from 'fabric';
import EditorStateMachine from '@/editorStateMachine';
import Graphics from '@/graphics';
import Annotation from '@/component/annotation';
import Line from '@/component/line';
import ResizeUi from '@/ui/resize';
import FlipUi from '@/ui/flip';
import RotateUi from '@/ui/rotate';
import DrawUi from '@/ui/draw';
import MosaicUi from '@/ui/mosaic';
import MaskUi from '@/ui/mask';
import PersistenceManager from '@/ui/persistenceManager';
import { createDragState } from '@/helper/dragCloneHelper';
import { SnapGuideController } from '@/helper/snapGuideHelper';
import { attachArrowListeners } from '@/helper/arrowDrawHelper';
import { drawingModes } from '@/consts';

const mockLocale = { localize: (key) => key };
const mockMakeSvgIcon = () => '<svg></svg>';

describe('UX Phase 2 (P1-A): 工作流保护、快捷键、修饰键解耦与子菜单一致性', () => {
  test('EditorStateMachine PERSISTENT_MODES 应包含 compress', () => {
    const sm = new EditorStateMachine();
    expect(sm.shouldKeepModeOnDeselect('compress')).toBe(true);
    expect(sm.shouldKeepModeOnDeselect(drawingModes.COMPRESS)).toBe(true);
  });

  test('Ctrl/Cmd 专用拖拽复制，Alt 专用临时禁吸附，二者不再冲突', () => {
    const target = { left: 10, top: 20 };
    expect(createDragState(target, { ctrlKey: true }, { x: 0, y: 0 }).isCopyCandidate).toBe(true);
    expect(createDragState(target, { metaKey: true }, { x: 0, y: 0 }).isCopyCandidate).toBe(true);
    expect(createDragState(target, { altKey: true }, { x: 0, y: 0 }).isCopyCandidate).toBe(false);

    const el = document.createElement('canvas');
    const graphics = new Graphics(el);
    const snap = new SnapGuideController(graphics);
    const rect = new fabric.Rect({ left: 2, top: 10, width: 40, height: 40 });
    graphics.add(rect);

    // 按住 Alt 应禁用吸附（不修正 left=2）
    snap._handleObjectMoving({ target: rect, e: { altKey: true, ctrlKey: false } });
    expect(rect.left).toBe(2);
    snap.destroy();
  });

  test('arrowDrawHelper 在非 Draw 模式下不应给马赛克路径添加箭头', () => {
    const el = document.createElement('canvas');
    const canvas = new fabric.Canvas(el);
    canvas.freeDrawingBrush.color = '#ff0000';
    let inDraw = false;
    attachArrowListeners(
      canvas,
      () => 'single',
      () => inDraw
    );

    const path = new fabric.Path('M 0 0 L 50 0');
    const origLen = path.path.length;
    canvas.fire('path:created', { path });
    expect(path.path.length).toBe(origLen);

    inDraw = true;
    canvas.fire('path:created', { path });
    expect(path.path.length).toBeGreaterThan(origLen);
  });

  test('Annotation 放置一次仅产生 1 个成组对象与 1 次 ADD_OBJECT 事件', () => {
    const el = document.createElement('canvas');
    const graphics = new Graphics(el);
    const canvas = graphics.getCanvas();
    const annotation = new Annotation(graphics);
    const addSpy = jest.fn();
    graphics.on('addObject', addSpy);

    annotation.addAnnotationAt(100, 120);

    expect(canvas.getObjects().length).toBe(1);
    expect(canvas.getObjects()[0].type).toBe('group');
    expect(canvas.getObjects()[0]._isAnnotation).toBe(true);
    expect(addSpy).toHaveBeenCalledTimes(1);
  });

  test('Line 支持 Shift 正交吸附且零长度点击不触发 ADD_OBJECT 污染撤销栈', () => {
    const el = document.createElement('canvas');
    const graphics = new Graphics(el);
    const canvas = graphics.getCanvas();
    const line = new Line(graphics);
    const addSpy = jest.fn();
    graphics.on('addObject', addSpy);

    jest.spyOn(canvas, 'getPointer').mockReturnValueOnce({ x: 10, y: 10 });
    line._onFabricMouseDown({ e: {} });
    expect(addSpy).not.toHaveBeenCalled();

    // 零长度松手应移除对象且不发 ADD_OBJECT
    line._onFabricMouseUp();
    expect(addSpy).not.toHaveBeenCalled();
    expect(canvas.getObjects().length).toBe(0);

    // 按住 Shift 拖动接近水平方向应吸附到 0°（y2 === y1）
    jest.spyOn(canvas, 'getPointer').mockReturnValueOnce({ x: 10, y: 10 });
    line._onFabricMouseDown({ e: {} });
    jest.spyOn(canvas, 'getPointer').mockReturnValueOnce({ x: 110, y: 18 });
    line._onFabricMouseMove({ e: { shiftKey: true } });
    expect(Math.round(line._line.y2)).toBe(10);
    line._onFabricMouseUp();
    expect(addSpy).toHaveBeenCalledTimes(1);
  });

  test('Resize 默认勾选锁定宽高比，且取消时正确清除 apply 按钮高亮', () => {
    const root = document.createElement('div');
    const resizeUi = new ResizeUi(root, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const resetSpy = jest.fn();
    resizeUi.addEvent({
      modeChange: jest.fn(),
      getCurrentDimensions: () => ({ width: 200, height: 100 }),
      preview: jest.fn(),
      lockAspectRatio: jest.fn(),
      resize: jest.fn(),
      reset: resetSpy,
      stopDrawingMode: jest.fn(),
    });

    expect(resizeUi._lockState).toBe(true);
    expect(resizeUi._els.lockAspectRatio.checked).toBe(true);

    resizeUi.changeApplyButtonStatus(true);
    expect(resizeUi._els.apply.classList.contains('active')).toBe(true);

    resizeUi._cancelEventHandler();
    expect(resetSpy).toHaveBeenCalled();
    expect(resizeUi._els.apply.classList.contains('active')).toBe(false);

    resizeUi.destroy();
  });

  test('Flip 进入时同步当前目标翻转态；Rotate 超 ±360° 环绕不静默失效', () => {
    const flipRoot = document.createElement('div');
    const flipUi = new FlipUi(flipRoot, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    flipUi.addEvent({
      flip: jest.fn(() => Promise.resolve({ flipX: true, flipY: false })),
      getFlipTarget: () => null,
      getFlipSetting: () => ({ flipX: true, flipY: false }),
    });
    flipUi.changeStartMode();
    expect(flipUi.flipStatus).toBe(true);
    expect(flipUi._els.flipButton.classList.contains('flipX')).toBe(true);
    flipUi.destroy();

    const rotRoot = document.createElement('div');
    const rotateUi = new RotateUi(rotRoot, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const setAngle = jest.fn();
    const rotate = jest.fn();
    rotateUi.addEvent({ rotate, setAngle, modeChange: jest.fn() });
    rotateUi.setRangeBarAngle('setAngle', 360);
    rotRoot.querySelector('.tie-rotate-button .clockwise').click();
    expect(setAngle).toHaveBeenCalledWith(30);
    rotateUi.destroy();
  });

  test('Draw 待机点箭头自动恢复绘制；Mosaic 待机隐藏画笔粗细；Mask 未选图禁用应用', () => {
    const drawRoot = document.createElement('div');
    const drawUi = new DrawUi(drawRoot, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const setDrawMode = jest.fn();
    drawUi.addEvent({
      setDrawMode,
      stopDrawingMode: jest.fn(),
      changeSelectableAll: jest.fn(),
      discardSelection: jest.fn(),
      setColor: jest.fn(),
    });
    drawUi.type = null;
    drawRoot.querySelector('.arrow-single').click();
    expect(setDrawMode).toHaveBeenCalled();
    drawUi.destroy();

    const mosaicRoot = document.createElement('div');
    const mosaicUi = new MosaicUi(mosaicRoot, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    mosaicUi.addEvent({
      setMosaicMode: jest.fn(),
      stopDrawingMode: jest.fn(),
      changeSelectableAll: jest.fn(),
      discardSelection: jest.fn(),
      changeMosaicSize: jest.fn(),
      changeMosaicBrushWidth: jest.fn(),
    });
    mosaicUi._changeMosaicType('brush');
    expect(mosaicUi._els.brushRangeWrap.style.display).toBe('inline-block');
    mosaicUi.changeStandbyMode();
    expect(mosaicUi._els.brushRangeWrap.style.display).toBe('none');
    mosaicUi.destroy();

    const maskRoot = document.createElement('div');
    const maskUi = new MaskUi(maskRoot, {
      locale: mockLocale,
      makeSvgIcon: mockMakeSvgIcon,
      menuBarPosition: 'top',
      usageStatistics: false,
    });
    const applyFilter = jest.fn();
    maskUi.addEvent({ applyFilter, loadImageFromURL: jest.fn() });
    maskRoot.querySelector('.tie-mask-apply').click();
    expect(applyFilter).not.toHaveBeenCalled();
    maskUi.destroy();
  });

  test('PersistenceManager.destroy 应先刷新未落盘的防抖配置', () => {
    const key = `test_persist_flush_${Date.now()}`;
    const pm = new PersistenceManager({ enable: true, storageKey: key });
    pm.saveToolConfig('draw', { width: 18 });
    pm.destroy();

    const saved = JSON.parse(window.localStorage.getItem(key));
    expect(saved.tools.draw.width).toBe(18);
    window.localStorage.removeItem(key);
  });
});
