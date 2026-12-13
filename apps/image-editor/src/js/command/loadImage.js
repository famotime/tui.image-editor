import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { IMAGE_LOADER } = componentNames;

const command = {
  name: commandNames.LOAD_IMAGE,

  /**
   * Load an image and initialize the artboard
   * @param {Graphics} graphics - Graphics instance
   * @param {string} imageName - Image name
   * @param {string|fabric.Image} imgUrl - Image Url or fabric.Image
   * @returns {Promise}
   */
  execute(graphics, imageName, imgUrl) {
    const loader = graphics.getComponent(IMAGE_LOADER);
    const prevCanvasSize = graphics.getCanvasSize
      ? graphics.getCanvasSize()
      : { width: 0, height: 0 };
    const prevImage = loader.getCanvasImage();
    const prevImageWidth = prevCanvasSize.width || (prevImage ? prevImage.width : 0);
    const prevImageHeight = prevCanvasSize.height || (prevImage ? prevImage.height : 0);
    const prevArtboard = graphics.getArtboard
      ? graphics.getArtboard()
      : { width: 0, height: 0, background: 'transparent' };
    const prevLegacyCanvasImage = graphics.canvasImage;
    const objects = graphics.removeAll(true).filter((objectItem) => objectItem.type !== 'cropzone');

    objects.forEach((objectItem) => {
      if (!objectItem.__isLayerLocked) {
        objectItem.evented = true;
      }
    });

    this.undoData = {
      name: loader.getImageName(),
      image: prevLegacyCanvasImage,
      artboard: prevArtboard,
      objects,
    };

    return loader
      .load(imageName, imgUrl)
      .then((newImage) => ({
        oldWidth: prevImageWidth,
        oldHeight: prevImageHeight,
        newWidth: newImage.width,
        newHeight: newImage.height,
      }))
      ['catch']((err) => {
        graphics.add(objects);
        if (prevLegacyCanvasImage) {
          graphics.setCanvasImage(this.undoData.name, prevLegacyCanvasImage);
        }
        if (graphics.setArtboardDimension && prevArtboard) {
          graphics.setArtboardDimension(prevArtboard);
          graphics.adjustCanvasDimension();
        }

        return Promise.reject(err);
      });
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const loader = graphics.getComponent(IMAGE_LOADER);
    const { objects, name, image, artboard } = this.undoData;

    graphics.removeAll(true);
    graphics.add(objects);

    if (image) {
      graphics.setCanvasImage(name, image);
      graphics.adjustCanvasDimension();

      return Promise.resolve(image);
    }

    graphics.setCanvasImage(name, null);
    if (graphics.setArtboardDimension && artboard) {
      graphics.setArtboardDimension({
        width: artboard.width || 0,
        height: artboard.height || 0,
      });
      if (graphics.setArtboardBackground && artboard.background) {
        graphics.setArtboardBackground(artboard.background);
      }
      if (artboard.width > 0 && artboard.height > 0) {
        graphics.adjustCanvasDimension();
      } else {
        graphics.getCanvas().renderAll();
      }

      return Promise.resolve();
    }

    return loader.load(name, image);
  },
};

commandFactory.register(command);

export default command;
