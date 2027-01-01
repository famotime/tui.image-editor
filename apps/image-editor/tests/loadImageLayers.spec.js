import { fabric } from 'fabric';
import Graphics from '@/graphics';
import ImageEditor from '@/imageEditor';
import { rejectMessages } from '@/consts';

describe('ImageLoader.loadLayers & ImageEditor.loadImageLayers', () => {
  let graphics;
  let loader;
  let canvas;
  let fromURLSpy;

  beforeEach(() => {
    const el = document.createElement('div');
    graphics = new Graphics(el, { cssMaxWidth: 800, cssMaxHeight: 600 });
    canvas = graphics.getCanvas();
    loader = graphics.getComponent('IMAGE_LOADER');
  });

  afterEach(() => {
    if (fromURLSpy) {
      fromURLSpy.mockRestore();
      fromURLSpy = null;
    }
    graphics.destroy();
  });

  it('should load multiple images as independent layers without fit-to-canvas downscaling', async () => {
    fromURLSpy = jest.spyOn(fabric.Image, 'fromURL').mockImplementation((url, callback) => {
      const sizeMap = {
        'blob:1': { width: 1200, height: 800 },
        'blob:2': { width: 600, height: 400 },
      };
      const dims = sizeMap[url] || { width: 100, height: 100 };
      const img = new fabric.Image(null, {
        width: dims.width,
        height: dims.height,
      });
      callback(img);
    });

    const result = await loader.loadLayers(
      [
        {
          url: 'blob:1',
          name: 'img1.png',
          left: 600,
          top: 400,
          sourceAssetPath: 'assets/img1.png',
        },
        {
          url: 'blob:2',
          name: 'img2.png',
          left: 1500,
          top: 400,
          sourceAssetPath: 'assets/img2.png',
        },
      ],
      {
        artboardWidth: 1800,
        artboardHeight: 800,
      }
    );

    expect(result.loadedCount).toBe(2);
    expect(result.failedItems).toHaveLength(0);
    expect(result.width).toBe(1800);
    expect(result.height).toBe(800);
    expect(graphics.getArtboard()).toMatchObject({ width: 1800, height: 800 });

    const objects = canvas.getObjects().filter((o) => o.type === 'image');
    expect(objects).toHaveLength(2);
    expect(objects[0]).toMatchObject({
      layerName: 'img1.png',
      sourceAssetPath: 'assets/img1.png',
      left: 600,
      top: 400,
      scaleX: 1,
      scaleY: 1,
      selectable: true,
    });
    expect(objects[1]).toMatchObject({
      layerName: 'img2.png',
      sourceAssetPath: 'assets/img2.png',
      left: 1500,
      top: 400,
      scaleX: 1,
      scaleY: 1,
      selectable: true,
    });
  });

  it('should skip failed images and still load remaining layers', async () => {
    fromURLSpy = jest.spyOn(fabric.Image, 'fromURL').mockImplementation((url, callback) => {
      if (url === 'https://broken.example.com/a.png') {
        callback(null);

        return;
      }
      const img = new fabric.Image(null, { width: 300, height: 200 });
      callback(img);
    });

    const result = await loader.loadLayers([
      { url: 'https://broken.example.com/a.png', name: 'broken.png' },
      { url: 'blob:ok', name: 'ok.png', left: 150, top: 100 },
    ]);

    expect(result.loadedCount).toBe(1);
    expect(result.failedItems).toHaveLength(1);
    expect(result.failedItems[0]).toMatchObject({
      index: 0,
      url: 'https://broken.example.com/a.png',
      name: 'broken.png',
    });
    expect(result.width).toBe(300);
    expect(result.height).toBe(200);
  });

  it('should reject when all images fail or parameters are empty', async () => {
    await expect(loader.loadLayers([])).rejects.toBe(rejectMessages.invalidParameters);

    fromURLSpy = jest.spyOn(fabric.Image, 'fromURL').mockImplementation((url, callback) => {
      callback(null);
    });
    await expect(loader.loadLayers([{ url: 'blob:bad' }])).rejects.toBe(
      rejectMessages.loadingImageFailed
    );
  });

  it('ImageEditor.prototype.loadImageLayers should reject invalid params', async () => {
    const editor = Object.create(ImageEditor.prototype);
    await expect(editor.loadImageLayers([])).rejects.toBe(rejectMessages.invalidParameters);
  });

  it('ImageEditor.prototype.loadImageLayers should activate UI menu events and resize editor', async () => {
    const activeMenuEvent = jest.fn();
    const resizeEditor = jest.fn();
    const fakeEditor = {
      _graphics: {
        getComponent: () => ({
          loadLayers: jest.fn().mockResolvedValue({
            loadedCount: 2,
            failedItems: [],
            width: 400,
            height: 200,
            objects: [],
          }),
        }),
      },
      stopDrawingMode: jest.fn(),
      clearUndoStack: jest.fn(),
      clearRedoStack: jest.fn(),
      ui: {
        activeMenuEvent,
        resizeEditor,
      },
    };

    await ImageEditor.prototype.loadImageLayers.call(fakeEditor, [{ url: 'blob:1' }]);
    expect(activeMenuEvent).toHaveBeenCalledTimes(1);
    expect(resizeEditor).toHaveBeenCalledTimes(1);
  });
});
