import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTargets } from '@/helper/layerCommandHelper';

const command = {
  name: commandNames.CHANGE_LAYER_OPACITY,

  /**
   * Change layer opacity
   * @param {Graphics} graphics - Graphics instance
   * @param {number|string} objectId - Object id, layerGroupId, or 'background'
   * @param {number} opacity - Target opacity (0 to 1)
   * @returns {Promise}
   */
  execute(graphics, objectId, opacity) {
    const canvas = graphics.getCanvas();
    const targets = findLayerTargets(graphics, objectId, true);

    if (!targets.length) {
      return Promise.reject(rejectMessages.noObject);
    }

    const prevOpacities = targets.map((target) => ({
      target,
      opacity: typeof target.opacity === 'number' ? target.opacity : 1,
    }));
    targets.forEach((target) => target.set('opacity', opacity));
    canvas.renderAll();

    this.undoData = {
      objectId,
      prevOpacities,
      prevOpacity: prevOpacities[0].opacity,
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
    const list = this.undoData && this.undoData.prevOpacities;

    if (Array.isArray(list) && list.length) {
      list.forEach(({ target, opacity }) => {
        target.set('opacity', opacity);
      });
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
