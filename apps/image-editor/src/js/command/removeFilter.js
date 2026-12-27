import commandFactory from '@/factory/command';
import { componentNames, commandNames } from '@/consts';

const { FILTER } = componentNames;

const command = {
  name: commandNames.REMOVE_FILTER,

  /**
   * Remove a filter from an image
   * @param {Graphics} graphics - Graphics instance
   * @param {string} type - Filter type
   * @returns {Promise}
   */
  execute(graphics, type) {
    const filterComp = graphics.getComponent(FILTER);
    const targetObj = filterComp.getSourceImage ? filterComp.getSourceImage() : null;
    const targetId = targetObj ? targetObj.id : null;

    this.undoData.targetId = targetId;
    this.undoData.options = filterComp.getOptions(type, targetId);

    return filterComp.remove(type, targetId);
  },

  /**
   * @param {Graphics} graphics - Graphics instance
   * @param {string} type - Filter type
   * @returns {Promise}
   */
  undo(graphics, type) {
    const filterComp = graphics.getComponent(FILTER);
    const { options, targetId } = this.undoData;

    return filterComp.add(type, options, targetId);
  },
};

commandFactory.register(command);

export default command;
