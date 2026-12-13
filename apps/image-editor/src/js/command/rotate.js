import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { ROTATION } = componentNames;

/**
 * Make undo data
 * @param {Component} rotationComp - rotation component
 * @returns {object} - undodata
 */
function makeUndoData(rotationComp) {
  const target = rotationComp._getTarget ? rotationComp._getTarget() : null;

  return {
    angle: rotationComp.getCurrentAngle(target ? target.id : null),
    targetId: target ? target.id : null,
  };
}

const command = {
  name: commandNames.ROTATE_IMAGE,

  /**
   * Rotate an image
   * @param {Graphics} graphics - Graphics instance
   * @param {string} type - 'rotate' or 'setAngle'
   * @param {number} angle - angle value (degree)
   * @param {boolean} isSilent - is silent execution or not
   * @returns {Promise}
   */
  execute(graphics, type, angle, isSilent) {
    const rotationComp = graphics.getComponent(ROTATION);
    let targetId = this.undoData ? this.undoData.targetId : null;

    if (!this.isRedo) {
      const undoData = makeUndoData(rotationComp);
      targetId = undoData.targetId;

      this.setUndoDataForGraphics(graphics, command.name, undoData, isSilent);
    }

    return rotationComp[type](angle, targetId);
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const rotationComp = graphics.getComponent(ROTATION);
    const [, type] = this.args;
    const targetId = this.undoData ? this.undoData.targetId : null;

    if (type === 'setAngle' || typeof this.undoData.angle === 'number') {
      return rotationComp.setAngle(this.undoData.angle, targetId);
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
