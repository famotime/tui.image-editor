import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { ROTATION } = componentNames;

/**
 * Make undo data
 * @param {Component} rotationComp - rotation component
 * @param {Graphics} graphics - graphics instance
 * @returns {object} - undodata
 */
function makeUndoData(rotationComp, graphics) {
  const target = rotationComp._resolveUnlockedTarget ? rotationComp._resolveUnlockedTarget() : null;
  if (target && target.type === 'activeSelection' && target.getObjects) {
    const members = target.getObjects().map((obj) => ({
      obj,
      id: graphics.getObjectId(obj),
      angle: obj.angle || 0,
      left: obj.left,
      top: obj.top,
    }));

    return {
      isMultiSelection: true,
      angle: target.angle || 0,
      members,
      targetId: null,
    };
  }

  const targetId = target ? target.id || graphics.getObjectId(target) : null;

  return {
    angle: rotationComp.getCurrentAngle(targetId),
    targetId,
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
      const undoData = makeUndoData(rotationComp, graphics);
      targetId = undoData.targetId;

      this.setUndoDataForGraphics(graphics, command.name, undoData, isSilent);
    }

    if (this.undoData && this.undoData.isMultiSelection && this.isRedo) {
      const canvas = graphics.getCanvas();
      const memberObjs = (this.undoData.members || [])
        .map((m) => m.obj || graphics.getObject(m.id))
        .filter((o) => o && canvas.contains(o));
      if (memberObjs.length > 1 && canvas.setActiveObject) {
        canvas.setActiveObject(new fabric.ActiveSelection(memberObjs, { canvas }));
      }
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

    if (this.undoData && this.undoData.isMultiSelection && Array.isArray(this.undoData.members)) {
      const canvas = graphics.getCanvas();
      if (canvas.discardActiveObject) {
        canvas.discardActiveObject();
      }
      this.undoData.members.forEach(({ obj, id, angle: prevAngle, left, top }) => {
        const item = obj || graphics.getObject(id);
        if (item) {
          item.set({ angle: prevAngle, left, top });
          item.setCoords();
        }
      });
      canvas.renderAll();

      return Promise.resolve(this.undoData.angle);
    }

    const targetId = this.undoData ? this.undoData.targetId : null;

    if (type === 'setAngle' || typeof this.undoData.angle === 'number') {
      return rotationComp.setAngle(this.undoData.angle, targetId);
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
