import { fabric } from 'fabric';
import Component from '@/interface/component';
import { componentNames, rejectMessages } from '@/consts';

const imageOption = {
  padding: 0,
  crossOrigin: 'Anonymous',
};

function readPositiveNumber(value, fallback) {
  return typeof value === 'number' && value > 0 ? value : fallback;
}

function configureLayerImage(oImage, item, selectionStyle) {
  const scaleX = readPositiveNumber(item.scaleX, 1);
  const scaleY = readPositiveNumber(item.scaleY, 1);
  const rawW = Math.max(1, oImage.width || 1) * scaleX;
  const rawH = Math.max(1, oImage.height || 1) * scaleY;
  const originX = item.originX || 'center';
  const originY = item.originY || 'center';
  const hasPos = typeof item.left === 'number' && typeof item.top === 'number';
  const left = hasPos ? item.left : rawW / 2;
  const top = hasPos ? item.top : rawH / 2;

  oImage.set(selectionStyle);
  oImage.set({
    originX,
    originY,
    left,
    top,
    scaleX,
    scaleY,
    angle: typeof item.angle === 'number' ? item.angle : 0,
    selectable: true,
    evented: true,
    crossOrigin: 'Anonymous',
  });
  oImage.layerName = item.name || oImage.layerName || 'Image';
  if (item.isBaseLayer) {
    oImage.isBaseLayer = true;
  }
  if (item.sourceAssetPath) {
    oImage.sourceAssetPath = item.sourceAssetPath;
  }

  return {
    rightEdge: originX === 'center' ? left + rawW / 2 : left + rawW,
    bottomEdge: originY === 'center' ? top + rawH / 2 : top + rawH,
  };
}

/**
 * ImageLoader components
 * @extends {Component}
 * @class ImageLoader
 * @param {Graphics} graphics - Graphics instance
 * @ignore
 */
class ImageLoader extends Component {
  constructor(graphics) {
    super(componentNames.IMAGE_LOADER, graphics);
  }

  /**
   * Load image from url or fabric.Image as an equal layer on the artboard
   * @param {?string} imageName - File name
   * @param {?(fabric.Image|string)} img - fabric.Image instance or URL of an image
   * @returns {Promise}
   */
  load(imageName, img) {
    if (!imageName && !img) {
      const canvas = this.getCanvas();
      canvas.backgroundImage = null;
      this.setCanvasImage('', null);
      if (this.graphics && this.graphics.setArtboardDimension) {
        this.graphics.setArtboardDimension({ width: 0, height: 0 });
      }
      canvas.renderAll();

      return Promise.resolve();
    }

    return this._loadImageInstance(img).then((oImage) => {
      const canvas = this.getCanvas();
      const width = Math.max(
        1,
        Math.round(oImage.getScaledWidth ? oImage.getScaledWidth() : oImage.width || 1)
      );
      const height = Math.max(
        1,
        Math.round(oImage.getScaledHeight ? oImage.getScaledHeight() : oImage.height || 1)
      );

      canvas.backgroundImage = null;
      this.setCanvasImage(imageName, null);

      const flipComp = this.graphics.getComponent
        ? this.graphics.getComponent(componentNames.FLIP)
        : null;
      if (flipComp && flipComp.resetState) {
        flipComp.resetState();
      }
      const rotComp = this.graphics.getComponent
        ? this.graphics.getComponent(componentNames.ROTATION)
        : null;
      if (rotComp && rotComp.resetState) {
        rotComp.resetState();
      }

      oImage.set(this.graphics.getScaledSelectionStyle());
      oImage.set({
        originX: 'center',
        originY: 'center',
        left: width / 2,
        top: height / 2,
        selectable: true,
        evented: true,
        crossOrigin: 'Anonymous',
      });
      oImage.layerName = imageName || oImage.layerName || 'Image';
      // 宿主靠这个标记识别初始底图，只持久化变换、不把会话 blob 地址写进矢量数据
      oImage.isBaseLayer = true;

      if (this.graphics.setArtboardDimension) {
        this.graphics.setArtboardDimension({ width, height });
      }
      this.adjustCanvasDimension();

      canvas.add(oImage);
      canvas.moveTo(oImage, 0);
      this.graphics._addFabricObject(oImage);
      this.graphics.createObjectProperties(oImage);
      canvas.renderAll();

      return oImage;
    });
  }

  /**
   * Load multiple images as independent, equal layers without fit-to-canvas downscaling
   * @param {Array.<Object>} layerItems - List of layer descriptors ({ url, name?, left?, top?, scaleX?, scaleY?, angle?, originX?, originY?, isBaseLayer?, sourceAssetPath? })
   * @param {Object} [options] - Optional settings ({ artboardWidth?, artboardHeight?, reset? })
   * @returns {Promise.<Object>}
   */
  loadLayers(layerItems, options = {}) {
    if (!Array.isArray(layerItems) || layerItems.length === 0) {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    const shouldReset = options.reset !== false;
    const canvas = this.getCanvas();

    return Promise.all(
      layerItems.map((item, index) =>
        this._loadImageInstance(item && item.url)
          .then((oImage) => ({ status: 'fulfilled', item, index, oImage }))
          ['catch']((error) => ({ status: 'rejected', item, index, error }))
      )
    ).then((results) => this._applyLoadedLayers(results, canvas, shouldReset, options));
  }

  /**
   * Apply loaded fabric.Image instances onto canvas as equal layers
   * @param {Array.<Object>} results - Settled load results
   * @param {fabric.Canvas} canvas - Fabric canvas
   * @param {boolean} shouldReset - Whether to clear existing objects and reset transform state
   * @param {Object} options - Layout options
   * @returns {Object}
   * @private
   */
  _applyLoadedLayers(results, canvas, shouldReset, options) {
    const loadedEntries = results.filter((entry) => entry.status === 'fulfilled');
    const failedItems = results
      .filter((entry) => entry.status === 'rejected')
      .map((entry) => ({
        index: entry.index,
        url: entry.item ? entry.item.url : '',
        name: entry.item ? entry.item.name : '',
        error: entry.error,
      }));

    if (loadedEntries.length === 0) {
      return Promise.reject(rejectMessages.loadingImageFailed);
    }

    if (shouldReset) {
      this._resetForLayerBatch(canvas, loadedEntries[0].item.name || 'Image');
    }

    const selectionStyle = this.graphics.getScaledSelectionStyle();
    let maxRight = 0;
    let maxBottom = 0;
    loadedEntries.forEach(({ item, oImage }) => {
      const bounds = configureLayerImage(oImage, item, selectionStyle);
      maxRight = Math.max(maxRight, bounds.rightEdge);
      maxBottom = Math.max(maxBottom, bounds.bottomEdge);
    });

    const artboardWidth = Math.max(
      1,
      Math.round(readPositiveNumber(options.artboardWidth, maxRight))
    );
    const artboardHeight = Math.max(
      1,
      Math.round(readPositiveNumber(options.artboardHeight, maxBottom))
    );

    if (this.graphics.setArtboardDimension) {
      this.graphics.setArtboardDimension({ width: artboardWidth, height: artboardHeight });
    }
    this.adjustCanvasDimension();

    const createdObjects = loadedEntries.map(({ oImage }) => {
      canvas.add(oImage);
      this.graphics._addFabricObject(oImage);
      this.graphics.createObjectProperties(oImage);

      return oImage;
    });
    canvas.renderAll();

    return {
      loadedCount: createdObjects.length,
      failedItems,
      width: artboardWidth,
      height: artboardHeight,
      objects: createdObjects,
    };
  }

  /**
   * Reset canvas and flip/rotation state before batch layer import
   * @param {fabric.Canvas} canvas - Fabric canvas
   * @param {string} primaryName - Primary image name
   * @private
   */
  _resetForLayerBatch(canvas, primaryName) {
    this.graphics.removeAll(true);
    canvas.backgroundImage = null;
    this.setCanvasImage(primaryName, null);

    const flipComp = this.graphics.getComponent
      ? this.graphics.getComponent(componentNames.FLIP)
      : null;
    if (flipComp && flipComp.resetState) {
      flipComp.resetState();
    }
    const rotComp = this.graphics.getComponent
      ? this.graphics.getComponent(componentNames.ROTATION)
      : null;
    if (rotComp && rotComp.resetState) {
      rotComp.resetState();
    }
  }

  /**
   * Resolve URL or fabric.Image into a fabric.Image instance
   * @param {?(fabric.Image|string)} img - fabric.Image instance or URL
   * @returns {Promise<fabric.Image>}
   * @private
   */
  _loadImageInstance(img) {
    if (!img) {
      return Promise.reject(rejectMessages.loadImage);
    }

    if (img instanceof fabric.Image || (typeof img === 'object' && img.type === 'image')) {
      const el = img.getElement ? img.getElement() : img._element;
      const isValidDomMedia =
        (typeof HTMLImageElement !== 'undefined' && el instanceof HTMLImageElement) ||
        (typeof HTMLCanvasElement !== 'undefined' && el instanceof HTMLCanvasElement);
      if (el && !isValidDomMedia) {
        img._element = null;
        img._originalElement = null;
      }

      return Promise.resolve(img);
    }

    return new Promise((resolve, reject) => {
      fabric.Image.fromURL(
        img,
        (oImage) => {
          if (oImage && oImage.getElement && oImage.getElement()) {
            resolve(oImage);
          } else if (oImage && oImage.width) {
            resolve(oImage);
          } else {
            reject(rejectMessages.loadingImageFailed);
          }
        },
        imageOption
      );
    });
  }
}

export default ImageLoader;
