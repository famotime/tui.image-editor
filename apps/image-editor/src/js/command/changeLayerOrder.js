import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTarget } from '@/helper/layerCommandHelper';

const command = {
  name: commandNames.CHANGE_LAYER_ORDER,

  /**
   * Change layer order
   * @param {Graphics} graphics - Graphics instance
   * @param {number|string} objectId - Object id
   * @param {number} toIndex - Target z-index
   * @returns {Promise}
   */
  execute(graphics, objectId, toIndex) {
    const canvas = graphics.getCanvas();
    const object = findLayerTarget(graphics, objectId, false);

    if (!object) {
      return Promise.reject(rejectMessages.noObject);
    }

    const fromIndex = canvas.getObjects().indexOf(object);
    if (fromIndex === -1) {
      return Promise.reject(rejectMessages.noObject);
    }

    canvas.moveTo(object, toIndex);
    canvas.renderAll();

    this.undoData = {
      objectId,
      fromIndex,
      toIndex,
    };

    return Promise.resolve({
      objectId,
      fromIndex,
      toIndex,
    });
  },

  /**
   * Undo layer order change
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const canvas = graphics.getCanvas();
    const object = findLayerTarget(graphics, this.undoData.objectId, false);

    if (object) {
      canvas.moveTo(object, this.undoData.fromIndex);
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
