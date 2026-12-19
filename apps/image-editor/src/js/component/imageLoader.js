import { fabric } from 'fabric';
import Component from '@/interface/component';
import { componentNames, rejectMessages } from '@/consts';

const imageOption = {
  padding: 0,
  crossOrigin: 'Anonymous',
};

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
