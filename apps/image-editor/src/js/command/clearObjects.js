import commandFactory from '@/factory/command';
import { commandNames } from '@/consts';

const command = {
  name: commandNames.CLEAR_OBJECTS,

  /**
   * Clear all objects without background (main) image
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  execute(graphics) {
    return new Promise((resolve) => {
      const canvas = graphics.getCanvas ? graphics.getCanvas() : null;
      const beforeObjects = canvas && canvas.getObjects ? canvas.getObjects().slice() : [];
      const removed = graphics.removeAll();
      this.undoData.objects = removed;
      this.undoData.indices = removed.map((obj) => beforeObjects.indexOf(obj));
      resolve();
    });
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   * @ignore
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
