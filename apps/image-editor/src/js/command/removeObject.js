import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';

const command = {
  name: commandNames.REMOVE_OBJECT,

  /**
   * Remove an object
   * @param {Graphics} graphics - Graphics instance
   * @param {number} id - object id
   * @returns {Promise}
   */
  execute(graphics, id) {
    return new Promise((resolve, reject) => {
      const canvas = graphics.getCanvas ? graphics.getCanvas() : null;
      const beforeObjects = canvas && canvas.getObjects ? canvas.getObjects().slice() : [];
      const removed = graphics.removeObjectById(id);

      this.undoData.objects = removed;
      this.undoData.indices = removed.map((obj) => beforeObjects.indexOf(obj));

      if (removed.length) {
        resolve();
      } else {
        reject(rejectMessages.noObject);
      }
    });
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    const { objects = [], indices = [] } = this.undoData;
    const canvas = graphics.getCanvas ? graphics.getCanvas() : null;
    const pairs = objects
      .map((obj, idx) => ({ obj, index: typeof indices[idx] === 'number' ? indices[idx] : -1 }))
      .sort((a, b) => a.index - b.index);

    graphics.add(pairs.map((p) => p.obj));
    if (canvas && canvas.moveTo) {
      pairs.forEach(({ obj, index }) => {
        if (index >= 0) {
          canvas.moveTo(obj, index);
        }
      });
      if (canvas.renderAll) {
        canvas.renderAll();
      }
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
