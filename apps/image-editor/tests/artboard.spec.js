import { fabric } from 'fabric';
import ImageEditor from '@/imageEditor';
import Graphics from '@/graphics';
import Invoker from '@/invoker';
import commandFactory from '@/factory/command';
import loadImageCommand from '@/command/loadImage';
import updateArtboardCommand from '@/command/updateArtboard';
import { componentNames, commandNames as commands } from '@/consts';
import {
  calcLayersBoundingBox,
  isObjectOverflowingArtboard,
  applyArtboardBackground,
} from '@/helper/artboardClipHelper';

describe('Artboard Decoupling & Overflow Helper (Phase 1)', () => {
  let graphics, invoker, canvas;

  beforeAll(() => {
    commandFactory.register(loadImageCommand);
    commandFactory.register(updateArtboardCommand);
  });

  beforeEach(() => {
    graphics = new Graphics(document.createElement('div'));
    invoker = new Invoker();
    canvas = graphics.getCanvas();
  });

  afterEach(() => {
    graphics.destroy();
  });

  it('loads initial image as an equal selectable layer without setting canvas.backgroundImage', async () => {
    const img = new fabric.Image(null, { width: 400, height: 300 });
    await invoker.execute(commandFactory.create(commands.LOAD_IMAGE, graphics, 'photo.png', img));

    expect(canvas.backgroundImage).toBeNull();
    expect(graphics.canvasImage).toBeNull();
    expect(canvas.getObjects()).toContain(img);
    expect(img.selectable).toBe(true);
    expect(img.evented).toBe(true);
    expect(img.layerName).toBe('photo.png');
    expect(graphics.getArtboard()).toEqual({
      width: 400,
      height: 300,
      background: 'transparent',
    });
    expect(graphics.getCanvasSize()).toEqual({ width: 400, height: 300 });
  });

  it('scales artboard and image layers proportionally in Resize component and restores on cancel', async () => {
    const img = new fabric.Image(null, { width: 300, height: 200 });
    await invoker.execute(commandFactory.create(commands.LOAD_IMAGE, graphics, 'first.png', img));

    const resizeComp = graphics.getComponent(componentNames.RESIZE);
    resizeComp.start();
    resizeComp._onZoneModified({ width: 600, height: 200 });

    expect(graphics.getArtboard()).toMatchObject({ width: 600, height: 200 });
    expect(img.scaleX).toBeCloseTo(2);
    expect(img.scaleY).toBeCloseTo(1);

    // Cancel without applying restores both artboard and layer scale
    resizeComp.end();
    expect(graphics.getArtboard()).toMatchObject({ width: 300, height: 200 });
    expect(img.scaleX).toBeCloseTo(1);
    expect(img.scaleY).toBeCloseTo(1);
  });

  it('executes updateArtboard dimension, background, and fitToLayers with full undo/redo', async () => {
    const img1 = new fabric.Image(null, {
      width: 200,
      height: 150,
      originX: 'left',
      originY: 'top',
      left: 50,
      top: 40,
    });
    const img2 = new fabric.Image(null, {
      width: 200,
      height: 150,
      originX: 'left',
      originY: 'top',
      left: 250,
      top: 40,
    });
    graphics.setArtboardDimension({ width: 300, height: 200 });
    canvas.add(img1, img2);

    // 1. Fit artboard to layers (union bbox: left=50, top=40, width=400, height=150)
    await invoker.execute(
      commandFactory.create(commands.UPDATE_ARTBOARD, graphics, 'fitToLayers')
    );

    expect(graphics.getArtboard()).toMatchObject({ width: 400, height: 150 });
    expect(img1.left).toBe(0);
    expect(img1.top).toBe(0);
    expect(img2.left).toBe(200);
    expect(img2.top).toBe(0);

    // Undo fitToLayers
    await invoker.undo();
    expect(graphics.getArtboard()).toMatchObject({ width: 300, height: 200 });
    expect(img1.left).toBe(50);
    expect(img1.top).toBe(40);
    expect(img2.left).toBe(250);

    // 2. Background color update and undo
    await invoker.execute(
      commandFactory.create(commands.UPDATE_ARTBOARD, graphics, 'background', {
        background: '#ffffff',
      })
    );
    expect(graphics.getArtboard().background).toBe('#ffffff');
    expect(canvas.backgroundColor).toBe('#ffffff');

    await invoker.undo();
    expect(graphics.getArtboard().background).toBe('transparent');
    expect(canvas.backgroundColor).toBe('');
  });

  it('detects layer bounding box and artboard overflow accurately', () => {
    const rect = new fabric.Rect({
      originX: 'left',
      originY: 'top',
      left: 250,
      top: 10,
      width: 100,
      height: 80,
    });
    canvas.add(rect);

    const bbox = calcLayersBoundingBox(canvas);
    expect(bbox.left).toBeCloseTo(250, 1);
    expect(bbox.top).toBeCloseTo(10, 1);
    expect(bbox.width).toBeGreaterThanOrEqual(100);
    expect(bbox.height).toBeGreaterThanOrEqual(80);

    expect(isObjectOverflowingArtboard(rect, { width: 300, height: 200 })).toBe(true);
    expect(isObjectOverflowingArtboard(rect, { width: 400, height: 200 })).toBe(false);

    applyArtboardBackground(canvas, 'transparent');
    expect(canvas.backgroundColor).toBe('');
    applyArtboardBackground(canvas, '#123456');
    expect(canvas.backgroundColor).toBe('#123456');
  });

  it('fits artboard accurately during ActiveSelection, shifts hidden layers in lockstep, preserves selection, and undoes cleanly', async () => {
    const img1 = new fabric.Image(null, {
      originX: 'left',
      originY: 'top',
      left: 50,
      top: 40,
      width: 200,
      height: 150,
    });
    const img2 = new fabric.Image(null, {
      originX: 'left',
      originY: 'top',
      left: 250,
      top: 100,
      width: 200,
      height: 150,
    });
    const hiddenImg = new fabric.Image(null, {
      originX: 'left',
      originY: 'top',
      left: 500,
      top: 500,
      width: 100,
      height: 100,
      visible: false,
    });
    graphics.setArtboardDimension({ width: 300, height: 200 });
    canvas.add(img1, img2, hiddenImg);
    canvas.setActiveObject(new fabric.ActiveSelection([img1, img2], { canvas }));

    await invoker.execute(
      commandFactory.create(commands.UPDATE_ARTBOARD, graphics, 'fitToLayers')
    );

    // Union of visible layers only: x in [50, 450] (400), y in [40, 250] (210)
    expect(graphics.getArtboard()).toMatchObject({ width: 400, height: 210 });
    const active = canvas.getActiveObject();
    expect(active).not.toBeNull();
    expect(active.type).toBe('activeSelection');
    expect(active.getObjects()).toEqual(expect.arrayContaining([img1, img2]));

    // Inspect world-space positions after releasing selection
    canvas.discardActiveObject();
    expect(img1.left).toBeCloseTo(0, 1);
    expect(img1.top).toBeCloseTo(0, 1);
    expect(img2.left).toBeCloseTo(200, 1);
    expect(img2.top).toBeCloseTo(60, 1);
    // Hidden layer shifted by the same (-50, -40) offset so relative placement stays intact
    expect(hiddenImg.left).toBeCloseTo(450, 1);
    expect(hiddenImg.top).toBeCloseTo(460, 1);

    // Undo restores artboard and every layer (including hidden layer)
    canvas.setActiveObject(new fabric.ActiveSelection([img1, img2], { canvas }));
    await invoker.undo();
    canvas.discardActiveObject();
    expect(graphics.getArtboard()).toMatchObject({ width: 300, height: 200 });
    expect(img1.left).toBeCloseTo(50, 1);
    expect(img1.top).toBeCloseTo(40, 1);
    expect(img2.left).toBeCloseTo(250, 1);
    expect(img2.top).toBeCloseTo(100, 1);
    expect(hiddenImg.left).toBeCloseTo(500, 1);
    expect(hiddenImg.top).toBeCloseTo(500, 1);
  });

  it('shrinks or expands artboard for negative-overflow layers, resets zoom, and skips empty/idempotent undo entries', async () => {
    const editorEl = document.createElement('div');
    const editor = new ImageEditor(editorEl, { cssMaxWidth: 1000, cssMaxHeight: 800 });
    const editorCanvas = editor._graphics.getCanvas();

    const img = new fabric.Image(null, {
      originX: 'left',
      originY: 'top',
      left: -30,
      top: -20,
      width: 120,
      height: 80,
    });
    editor._graphics.setArtboardDimension({ width: 800, height: 600 });
    editorCanvas.add(img);
    editor._graphics.createObjectProperties(img);

    // All hidden -> no-op and no undo entry pushed
    img.set('visible', false);
    await editor.fitCanvasToLayers();
    expect(editor.getArtboard()).toMatchObject({ width: 800, height: 600 });
    expect(editor.isEmptyUndoStack()).toBe(true);

    // Visible again and zoomed in -> shrinks artboard to 120x80, shifts layer to (0, 0), resets zoom to 1
    img.set('visible', true);
    editor.zoom({ x: 60, y: 40, zoomLevel: 2 });
    expect(editor._graphics.getZoomLevel()).toBe(2);

    await editor.fitCanvasToLayers();
    expect(editor.getArtboard()).toMatchObject({ width: 120, height: 80 });
    expect(img.left).toBeCloseTo(0, 1);
    expect(img.top).toBeCloseTo(0, 1);
    expect(editor._graphics.getZoomLevel()).toBe(1);
    expect(editor._invoker._undoStack.length).toBe(1);

    // Calling fitCanvasToLayers again when already tightly fitted pushes no extra undo entry
    await editor.fitCanvasToLayers();
    expect(editor._invoker._undoStack.length).toBe(1);

    editor.destroy();
  });
});
