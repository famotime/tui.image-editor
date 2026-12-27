import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { RESIZE } = componentNames;

const command = {
  name: commandNames.RESIZE_IMAGE,

  /**
   * Resize an image
   * @param {Graphics} graphics - Graphics instance
   * @param {object} dimensions - Image Dimensions
   * @returns {Promise}
   */
  execute(graphics, dimensions) {
    const resizeComp = graphics.getComponent(RESIZE);
    const activeTarget = resizeComp.getTargetObject ? resizeComp.getTargetObject() : null;
    const targetObj =
      activeTarget ||
      (this.isRedo && this.undoData.targetId ? graphics.getObject(this.undoData.targetId) : null);

    if (targetObj) {
      if (!this.isRedo) {
        const prevProps = resizeComp.getPrevTargetProps ? resizeComp.getPrevTargetProps() : null;
        this.undoData.targetId = targetObj.id;
        this.undoData.props = prevProps || {
          originX: targetObj.originX,
          originY: targetObj.originY,
          left: targetObj.left,
          top: targetObj.top,
          scaleX: targetObj.scaleX,
          scaleY: targetObj.scaleY,
        };
        this.undoData.dimensions =
          resizeComp.getOriginalDimensions() || resizeComp.getCurrentDimensions();
      }

      return resizeComp.resize(dimensions, false, targetObj).then((result) => {
        resizeComp.setOriginalDimensions(null);

        return result;
      });
    }

    if (!this.isRedo) {
      this.undoData.dimensions =
        resizeComp.getOriginalDimensions() || resizeComp.getCurrentDimensions();
      if (!graphics.canvasImage && resizeComp.getPrevLayerTransforms) {
        this.undoData.layerTransforms =
          resizeComp.getPrevLayerTransforms() || resizeComp.captureLayerTransforms();
      }
    }

    return resizeComp.resize(dimensions).then((result) => {
      resizeComp.setOriginalDimensions(null);

      return result;
    });
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const resizeComp = graphics.getComponent(RESIZE);

    if (this.undoData.targetId && this.undoData.props) {
      const targetObj = graphics.getObject(this.undoData.targetId);
      if (targetObj) {
        targetObj.set(this.undoData.props);
        if (targetObj.setCoords) {
          targetObj.setCoords();
        }
        const canvas = graphics.getCanvas();
        if (canvas) {
          canvas.renderAll();
        }
      }

      return Promise.resolve();
    }

    if (!graphics.canvasImage && this.undoData.layerTransforms) {
      resizeComp.restoreLayerTransforms(this.undoData.layerTransforms);
      if (graphics.setArtboardDimension && this.undoData.dimensions) {
        graphics.setArtboardDimension(this.undoData.dimensions);
      }
      resizeComp.adjustCanvasDimensionBase();

      return Promise.resolve();
    }

    return resizeComp.resize(this.undoData.dimensions);
  },
};

commandFactory.register(command);

export default command;
