import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Icon from '@/component/icon';
import { drawingModes, zoomModes } from '@/consts';

describe('Icon', () => {
  let canvas, graphics, mockImage, icon;

  beforeAll(() => {
    graphics = new Graphics(document.createElement('canvas'));
    canvas = graphics.getCanvas();
    icon = new Icon(graphics);
  });

  beforeEach(() => {
    mockImage = new fabric.Image();
    graphics.setCanvasImage('mockImage', mockImage);
  });

  afterEach(() => {
    canvas.forEachObject((obj) => {
      canvas.remove(obj);
    });
  });

  describe('_onFabricMouseMove()', () => {
    let iconObj, fEvent;

    beforeEach(async () => {
      fEvent = { e: {} };
      icon._startPoint = { x: 300, y: 300 };

      await icon.add('arrow', { left: icon._startPoint.x, top: icon._startPoint.y, color: '#000' });

      [iconObj] = canvas.getObjects();
      iconObj.set({ width: 10, height: 10 });
    });

    it('should increase when dragging to the right-down from the starting point', () => {
      jest.spyOn(canvas, 'getPointer').mockReturnValue({ x: 500, y: 500 });

      icon._onFabricMouseMove(fEvent);

      expect(iconObj).toMatchObject({ scaleX: 40, scaleY: 40 });
    });

    it('should increase when dragging to the left-up from the starting point', () => {
      jest.spyOn(canvas, 'getPointer').mockReturnValue({ x: 100, y: 100 });

      icon._onFabricMouseMove(fEvent);

      expect(iconObj).toMatchObject({ scaleX: 40, scaleY: 40 });
    });
  });

  it('should insert the activated icon object on canvas', () => {
    icon.add('arrow');

    const activeObj = canvas.getActiveObject();

    expect(activeObj).not.toBeNull();
  });

  it('should insert the icon object on center of canvas image', () => {
    const centerPos = icon.getCanvasImage().getCenterPoint();

    icon.add('arrow');

    const { left, top, strokeWidth } = canvas.getActiveObject();
    const halfStrokeWidth = strokeWidth / 2;

    expect({ x: left + halfStrokeWidth, y: top + halfStrokeWidth }).toEqual(centerPos);
  });

  it('should create the arrow icon when parameter value is arrow', () => {
    const path = icon._pathMap.arrow;

    const createIconSpy = jest.spyOn(icon, '_createIcon').mockReturnValue(new fabric.Object({}));

    icon.add('arrow');

    expect(createIconSpy).toHaveBeenCalledWith(path);
  });

  it('should create the cancel icon when parameter value is cancel', () => {
    const path = icon._pathMap.cancel;

    const createIconSpy = jest.spyOn(icon, '_createIcon').mockReturnValue(new fabric.Object({}));

    icon.add('cancel');

    expect(createIconSpy).toHaveBeenCalledWith(path);
  });

  it('should change color of next inserted icon', () => {
    const color = '#ffffff';

    icon.add('arrow');

    expect(canvas.getActiveObject().fill).not.toBe(color);

    icon.setColor(color);
    icon.add('cancel');

    expect(canvas.getActiveObject().fill).toBe(color);
  });

  it('should enable perPixelTargetFind on added and deserialized icons', async () => {
    await icon.add('arrow');
    const [iconObj] = canvas.getObjects();

    expect(iconObj.perPixelTargetFind).toBe(true);

    await new Promise((resolve) => {
      fabric.Icon.fromObject(iconObj.toObject(), (restored) => {
        expect(restored.type).toBe('icon');
        expect(restored.perPixelTargetFind).toBe(true);
        resolve();
      });
    });
  });

  describe('drag state & cursor handling', () => {
    afterEach(() => {
      icon.end();
      jest.restoreAllMocks();
      canvas.defaultCursor = 'default';
      canvas.discardActiveObject();
    });

    it('should set crosshair cursor on start when nothing is selected and reset on end', () => {
      icon.start();
      expect(canvas.defaultCursor).toBe('crosshair');

      icon.end();
      expect(canvas.defaultCursor).toBe('default');
    });

    it('should set default cursor on start when a selectable object is already active', async () => {
      await icon.add('arrow', { left: 100, top: 100 });
      const [iconObj] = canvas.getObjects();
      canvas.setActiveObject(iconObj);

      icon.start();
      expect(canvas.defaultCursor).toBe('default');
    });

    it('should not draw a new icon on mousedown when target is selectable (move state)', async () => {
      await icon.add('arrow', { left: 100, top: 100 });
      const [existingIcon] = canvas.getObjects();
      existingIcon.selectable = true;

      icon.setStates('cancel', '#000000');
      icon.start();

      const addSpy = jest.spyOn(icon, 'add');
      icon._onFabricMouseDown({ e: {}, target: existingIcon });

      expect(addSpy).not.toHaveBeenCalled();
    });

    it('should draw a new icon on mousedown when target is non-selectable', async () => {
      const rect = new fabric.Rect({ left: 100, top: 100, width: 50, height: 50, selectable: false });
      canvas.add(rect);

      icon.setStates('arrow', '#000000');
      icon.start();

      const addSpy = jest.spyOn(icon, 'add');
      jest.spyOn(canvas, 'getPointer').mockReturnValue({ x: 120, y: 120 });
      icon._onFabricMouseDown({ e: {}, target: rect });

      expect(addSpy).toHaveBeenCalledWith('arrow', {
        left: 120,
        top: 120,
        fill: '#000000',
      });
    });

    it('should draw a new icon on mousedown over a selectable image layer after start()', () => {
      const imageLayer = new fabric.Image(document.createElement('canvas'));
      imageLayer.set({ selectable: true, evented: true });
      canvas.add(imageLayer);
      canvas.setActiveObject(imageLayer);

      icon.setStates('arrow', '#ff0000');
      icon.start();

      expect(imageLayer.selectable).toBe(false);
      expect(imageLayer.hoverCursor).toBe('crosshair');
      expect(canvas.defaultCursor).toBe('crosshair');

      const addSpy = jest.spyOn(icon, 'add');
      jest.spyOn(canvas, 'getPointer').mockReturnValue({ x: 80, y: 90 });
      icon._onFabricMouseDown({ e: {}, target: imageLayer });

      expect(addSpy).toHaveBeenCalledWith('arrow', {
        left: 80,
        top: 90,
        fill: '#ff0000',
      });
    });

    it('should not draw a new icon when in hand/pan mode or grab cursor state', () => {
      icon.setStates('arrow', '#000000');
      icon.start();

      const addSpy = jest.spyOn(icon, 'add');
      jest.spyOn(graphics, 'getZoomMode').mockReturnValue(zoomModes.HAND);

      icon._onFabricMouseDown({ e: {}, target: null });
      expect(addSpy).not.toHaveBeenCalled();

      jest.spyOn(graphics, 'getZoomMode').mockReturnValue(zoomModes.DEFAULT);
      canvas.defaultCursor = 'grab';
      icon._onFabricMouseDown({ e: {}, target: null });
      expect(addSpy).not.toHaveBeenCalled();
    });

    it('should sync defaultCursor on selection changes during ICON drawing mode', async () => {
      await icon.add('arrow', { left: 100, top: 100 });
      const [iconObj] = canvas.getObjects();
      jest.spyOn(graphics, 'getDrawingMode').mockReturnValue(drawingModes.ICON);

      icon.start();
      canvas.fire('selection:created', { target: iconObj });
      expect(canvas.defaultCursor).toBe('default');

      canvas.discardActiveObject();
      canvas.fire('selection:cleared');
      expect(canvas.defaultCursor).toBe('crosshair');
    });
  });
});
