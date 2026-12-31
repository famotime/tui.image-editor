import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { FLIP } = componentNames;

const command = {
  name: commandNames.FLIP_IMAGE,

  /**
   * flip an image
   * @param {Graphics} graphics - Graphics instance
   * @param {string} type - 'flipX' or 'flipY' or 'reset'
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, type) {
    const flipComp = graphics.getComponent(FLIP);
    const canvas = graphics.getCanvas();

    if (!this.isRedo) {
      const activeTarget = flipComp._resolveUnlockedTarget
        ? flipComp._resolveUnlockedTarget()
        : null;
      if (activeTarget && activeTarget.type === 'activeSelection' && activeTarget.getObjects) {
        this.undoData.isMultiSelection = true;
        this.undoData.members = activeTarget.getObjects().map((obj) => ({
          obj,
          id: graphics.getObjectId(obj),
          flipX: Boolean(obj.flipX),
          flipY: Boolean(obj.flipY),
          angle: obj.angle || 0,
          left: obj.left,
          top: obj.top,
        }));
      }
      this.undoData.setting = flipComp.getCurrentSetting();
    } else if (
      this.undoData &&
      this.undoData.isMultiSelection &&
      Array.isArray(this.undoData.members)
    ) {
      const memberObjs = this.undoData.members
        .map((m) => m.obj || graphics.getObject(m.id))
        .filter((o) => o && canvas.contains(o));
      if (memberObjs.length > 1 && canvas.setActiveObject) {
        canvas.setActiveObject(new fabric.ActiveSelection(memberObjs, { canvas }));
      }
    }

    const targetId = this.undoData && this.undoData.setting ? this.undoData.setting.targetId : null;

    return flipComp[type](targetId);
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const flipComp = graphics.getComponent(FLIP);

    if (this.undoData && this.undoData.isMultiSelection && Array.isArray(this.undoData.members)) {
      const canvas = graphics.getCanvas();
      if (canvas.discardActiveObject) {
        canvas.discardActiveObject();
      }
      this.undoData.members.forEach(({ obj, id, flipX, flipY, angle, left, top }) => {
        const item = obj || graphics.getObject(id);
        if (item) {
          item.set({ flipX, flipY, angle, left, top });
          item.setCoords();
        }
      });
      canvas.renderAll();

      return Promise.resolve(this.undoData.setting);
    }

    return flipComp.set(this.undoData.setting);
  },
};

commandFactory.register(command);

export default command;
