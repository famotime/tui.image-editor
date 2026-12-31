import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTargets } from '@/helper/layerCommandHelper';

const command = {
  name: commandNames.CHANGE_LAYER_ORDER,

  /**
   * Change layer order (supports single object or strokeGroup)
   * @param {Graphics} graphics - Graphics instance
   * @param {number|string} objectId - Object id or layerGroupId
   * @param {number} toIndex - Target z-index
   * @returns {Promise}
   */
  execute(graphics, objectId, toIndex) {
    const canvas = graphics.getCanvas();
    const targets = findLayerTargets(graphics, objectId, false);

    if (!targets.length) {
      return Promise.reject(rejectMessages.noObject);
    }

    const allObjects = canvas.getObjects();
    const captured = targets
      .map((obj) => ({ obj, fromIndex: allObjects.indexOf(obj) }))
      .filter((item) => item.fromIndex !== -1)
      .sort((a, b) => a.fromIndex - b.fromIndex);

    if (!captured.length) {
      return Promise.reject(rejectMessages.noObject);
    }

    const primaryFromIndex = captured[0].fromIndex;
    const clampedTo = Math.max(0, Math.min(allObjects.length - 1, toIndex));

    if (captured.length === 1 && primaryFromIndex === clampedTo) {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    captured.forEach(({ obj }, offset) => {
      const targetIdx = Math.max(0, Math.min(allObjects.length - 1, clampedTo + offset));
      canvas.moveTo(obj, targetIdx);
    });
    canvas.renderAll();

    this.undoData = {
      objectId,
      captured,
      fromIndex: primaryFromIndex,
      toIndex: clampedTo,
    };

    return Promise.resolve({
      objectId,
      fromIndex: primaryFromIndex,
      toIndex: clampedTo,
    });
  },

  /**
   * Undo layer order change
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const canvas = graphics.getCanvas();
    const captured = this.undoData && this.undoData.captured;

    if (Array.isArray(captured) && captured.length) {
      captured
        .slice()
        .sort((a, b) => a.fromIndex - b.fromIndex)
        .forEach(({ obj, fromIndex }) => {
          canvas.moveTo(obj, fromIndex);
        });
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
