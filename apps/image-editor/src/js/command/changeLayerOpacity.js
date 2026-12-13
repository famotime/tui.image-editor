import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTarget } from '@/helper/layerCommandHelper';

const command = {
  name: commandNames.CHANGE_LAYER_OPACITY,

  /**
   * Change layer opacity
   * @param {Graphics} graphics - Graphics instance
   * @param {number|string} objectId - Object id or 'background'
   * @param {number} opacity - Target opacity (0 to 1)
   * @returns {Promise}
   */
  execute(graphics, objectId, opacity) {
    const canvas = graphics.getCanvas();
    const target = findLayerTarget(graphics, objectId, true);

    if (!target) {
      return Promise.reject(rejectMessages.noObject);
    }

    const prevOpacity = typeof target.opacity === 'number' ? target.opacity : 1;
    target.set('opacity', opacity);
    canvas.renderAll();

    this.undoData = {
      objectId,
      prevOpacity,
      nextOpacity: opacity,
    };

    return Promise.resolve({
      objectId,
      opacity,
    });
  },

  /**
   * Undo opacity change
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const canvas = graphics.getCanvas();
    const target = findLayerTarget(graphics, this.undoData.objectId, true);

    if (target) {
      target.set('opacity', this.undoData.prevOpacity);
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
