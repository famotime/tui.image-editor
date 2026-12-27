import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Resize from '@/component/resize';
import commandFactory from '@/factory/command';
import { commandNames } from '@/consts';
import '@/command/resize';

describe('Resize', () => {
  let graphics, resize, mockImage;

  beforeAll(() => {
    graphics = new Graphics(document.createElement('canvas'));
    resize = new Resize(graphics);
  });

  beforeEach(() => {
    mockImage = new fabric.Image(null, { width: 100, height: 100 });
    graphics.setCanvasImage('mockImage', mockImage);
  });

  it('should return current image dimensions', () => {
    let currentDimensions = resize.getCurrentDimensions();

    expect(currentDimensions).toEqual({ width: 100, height: 100 });

    const newDimensions = { width: 20, height: 20 };

    resize.resize(newDimensions);
    currentDimensions = resize.getCurrentDimensions();

    expect(newDimensions).toEqual(currentDimensions);
  });

  it('should return original image dimensions after resizing', () => {
    const originalDimensionsBeforeResizing = resize.getOriginalDimensions();
    const newDimensions = { width: 20, height: 20 };

    resize.resize(newDimensions);
    const originalDimensionsAfterResizing = resize.getOriginalDimensions();

    expect(originalDimensionsBeforeResizing).toEqual(originalDimensionsAfterResizing);
  });

  it('should set original dimensions', () => {
    const newDimensions = { width: 20, height: 20 };

    resize.setOriginalDimensions(newDimensions);
    const originalDimensions = resize.getOriginalDimensions();

    expect(newDimensions).toEqual(originalDimensions);
  });

  it('should resize image', () => {
    const originalDimensions = resize.getOriginalDimensions();
    const newDimensions = { width: 20, height: 20 };

    resize.resize(newDimensions);
    let currentDimensions = resize.getCurrentDimensions();

    expect(newDimensions).toEqual(currentDimensions);

    resize.resize(originalDimensions);
    currentDimensions = resize.getCurrentDimensions();

    expect(originalDimensions).toEqual(currentDimensions);
  });

  it('should set original dimensions when drawing mode is started', () => {
    resize.setOriginalDimensions(null);

    resize.start();

    expect(resize.getOriginalDimensions()).not.toBeNull();
  });

  it('should have end method', () => {
    expect(typeof resize.end === 'function').toBe(true);
  });

  it('should return promise', async () => {
    const newDimensions = { width: 20, height: 20 };

    const obj = await resize.resize(newDimensions);

    expect(obj).toBeUndefined();
  });

  it('should create Resizezone on canvas and remove it on end', () => {
    resize.start();

    expect(resize._resizezone).not.toBeNull();
    expect(graphics.getCanvas().contains(resize._resizezone)).toBe(true);

    resize.end();
    expect(resize._resizezone).toBeNull();
  });

  it('should scale canvasImage and expand canvas on zone resizing and modified', () => {
    resize.start();
    const canvas = graphics.getCanvas();
    const canvasImage = graphics.getCanvasImage();

    resize._onZoneResizing({ width: 200, height: 180 });
    expect(canvasImage.left).toBe(0);
    expect(canvasImage.top).toBe(0);
    expect(canvas.width).toBeGreaterThanOrEqual(200);
    expect(canvas.height).toBeGreaterThanOrEqual(180);
    expect(resize.getCurrentDimensions()).toEqual({ width: 200, height: 180 });

    resize._onZoneModified({ width: 250, height: 220 });
    expect(canvasImage.left).toBe(0);
    expect(canvasImage.top).toBe(0);
    expect(canvas.width).toBe(250);
    expect(canvas.height).toBe(220);
    expect(resize.getCurrentDimensions()).toEqual({ width: 250, height: 220 });

    resize.end();
  });

  it('should sync dimensions and lock aspect ratio with Resizezone', () => {
    resize.start();

    resize.syncDimensions({ width: 150, height: 120 });
    expect(resize._resizezone.width).toBe(150);
    expect(resize._resizezone.height).toBe(120);

    resize.setLockAspectRatio(true);
    expect(resize._resizezone.lockUniScaling).toBe(true);

    resize.setLockAspectRatio(false);
    expect(resize._resizezone.lockUniScaling).toBe(false);

    resize.end();
  });

  it('should reset zoom to 100% and align Resizezone to image edges when zoom is not 100%', () => {
    const canvas = graphics.getCanvas();
    canvas.setZoom(2.0);
    canvas.setViewportTransform([2, 0, 0, 2, 50, 50]);

    resize.start();

    expect(canvas.getZoom()).toBe(1.0);
    expect(canvas.viewportTransform).toEqual([1, 0, 0, 1, 0, 0]);
    expect(resize._resizezone.left).toBe(0);
    expect(resize._resizezone.top).toBe(0);
    expect(resize._resizezone.width).toBe(100);
    expect(resize._resizezone.height).toBe(100);
    expect(graphics.getCanvasImage().left).toBe(0);
    expect(graphics.getCanvasImage().top).toBe(0);

    resize.end();
  });

  it('should synchronize wrapperEl, lowerCanvasEl, and upperCanvasEl CSS dimensions on syncDimensions', () => {
    const canvas = graphics.getCanvas();
    resize.start();
    resize._displayScale = 0.5;

    resize.syncDimensions({ width: 200, height: 100 });

    const styledEls = [canvas.wrapperEl, canvas.lowerCanvasEl, canvas.upperCanvasEl].filter(
      Boolean
    );
    expect(styledEls.length).toBeGreaterThan(0);
    styledEls.forEach((el) => {
      expect(el.style.width).toBe('100px');
      expect(el.style.height).toBe('50px');
      expect(el.style.maxWidth).toBe('100px');
      expect(el.style.maxHeight).toBe('50px');
    });

    resize.end();
  });

  describe('dual-scope artboard mode', () => {
    it('should resize only selected image layer without changing artboard dimensions', async () => {
      const localGraphics = new Graphics(document.createElement('canvas'));
      const localResize = localGraphics.getComponent('RESIZE');
      const localCanvas = localGraphics.getCanvas();
      localGraphics.setCanvasImage('', null);
      localGraphics.setArtboardDimension({ width: 800, height: 600 });

      const baseImg = new fabric.Image(null, {
        left: 50,
        top: 40,
        width: 200,
        height: 100,
        scaleX: 1,
        scaleY: 1,
        originX: 'left',
        originY: 'top',
      });
      baseImg.isBaseLayer = true;
      baseImg.layerName = 'Photo';
      localCanvas.add(baseImg);
      localGraphics._addFabricObject(baseImg);
      localCanvas.setActiveObject(baseImg);
      localCanvas.setZoom(1.5);

      localResize.start();

      expect(localResize.getTargetObject()).toBe(baseImg);
      expect(localCanvas.getZoom()).toBe(1.5);
      expect(localResize._resizezone.left).toBe(50);
      expect(localResize._resizezone.top).toBe(40);
      expect(localResize.getCurrentDimensions()).toEqual({ width: 200, height: 100 });

      await localResize.resize({ width: 300, height: 150 });

      expect(baseImg.scaleX).toBeCloseTo(1.5);
      expect(baseImg.scaleY).toBeCloseTo(1.5);
      expect(localGraphics.getArtboard()).toMatchObject({ width: 800, height: 600 });

      localResize.end();
    });

    it('should undo and redo layer resize command without touching artboard', async () => {
      const localGraphics = new Graphics(document.createElement('canvas'));
      const localResize = localGraphics.getComponent('RESIZE');
      const localCanvas = localGraphics.getCanvas();
      localGraphics.setCanvasImage('', null);
      localGraphics.setArtboardDimension({ width: 800, height: 600 });

      const img = new fabric.Image(null, {
        left: 20,
        top: 30,
        width: 100,
        height: 80,
        scaleX: 1,
        scaleY: 1,
        originX: 'left',
        originY: 'top',
      });
      localCanvas.add(img);
      localGraphics._addFabricObject(img);
      localCanvas.setActiveObject(img);

      localResize.start();
      const cmd = commandFactory.create(commandNames.RESIZE_IMAGE, { width: 200, height: 160 });
      await cmd.execute(localGraphics, { width: 200, height: 160 });
      localResize.end();

      expect(img.scaleX).toBeCloseTo(2);
      expect(img.scaleY).toBeCloseTo(2);
      expect(localGraphics.getArtboard()).toMatchObject({ width: 800, height: 600 });

      await cmd.undo(localGraphics);
      expect(img.scaleX).toBeCloseTo(1);
      expect(img.scaleY).toBeCloseTo(1);
      expect(img.left).toBe(20);
      expect(img.top).toBe(30);

      cmd.isRedo = true;
      await cmd.execute(localGraphics, { width: 200, height: 160 });
      expect(img.scaleX).toBeCloseTo(2);
      expect(img.scaleY).toBeCloseTo(2);
    });

    it('should proportionally scale artboard and all layers when no image layer is selected (Image Size) and restore on undo', async () => {
      const localGraphics = new Graphics(document.createElement('canvas'));
      const localResize = localGraphics.getComponent('RESIZE');
      const localCanvas = localGraphics.getCanvas();
      localGraphics.setCanvasImage('', null);
      localGraphics.setArtboardDimension({ width: 800, height: 600 });

      const img = new fabric.Image(null, {
        left: 200,
        top: 150,
        width: 100,
        height: 80,
        scaleX: 1,
        scaleY: 1,
      });
      localCanvas.add(img);
      localGraphics._addFabricObject(img);
      localCanvas.discardActiveObject();

      localResize.start();
      expect(localResize.getTargetObject()).toBeNull();
      const cmd = commandFactory.create(commandNames.RESIZE_IMAGE, { width: 400, height: 300 });
      await cmd.execute(localGraphics, { width: 400, height: 300 });
      localResize.end();

      expect(localGraphics.getArtboard()).toMatchObject({ width: 400, height: 300 });
      expect(img.left).toBeCloseTo(100);
      expect(img.top).toBeCloseTo(75);
      expect(img.scaleX).toBeCloseTo(0.5);
      expect(img.scaleY).toBeCloseTo(0.5);

      await cmd.undo(localGraphics);
      expect(localGraphics.getArtboard()).toMatchObject({ width: 800, height: 600 });
      expect(img.left).toBeCloseTo(200);
      expect(img.top).toBeCloseTo(150);
      expect(img.scaleX).toBeCloseTo(1);
      expect(img.scaleY).toBeCloseTo(1);
    });
  });
});
