import extend from 'tui-code-snippet/object/extend';
import errorMessage from '@/factory/errorMessage';
import { rejectMessages } from '@/consts';

const createMessage = errorMessage.create;
const errorTypes = errorMessage.types;
const silentUndoCacheMap = new WeakMap();

/**
 * Restore an existing Fabric object on redo while preserving its original ID
 * @param {Graphics} graphics - Graphics instance
 * @param {fabric.Object} undoObject - Previously added object
 * @returns {Promise}
 */
export function redoStoredObject(graphics, undoObject) {
  if (!graphics.contains(undoObject)) {
    graphics.add(undoObject);
    graphics.setActiveObject(undoObject);

    return Promise.resolve(graphics.createObjectProperties(undoObject));
  }

  return Promise.reject(rejectMessages.redo);
}

/**
 * Command class
 * @class
 * @param {{name:function, execute: function, undo: function,
 *          executeCallback: function, undoCallback: function}} actions - Command actions
 * @param {Array} args - passing arguments on execute, undo
 * @ignore
 */
class Command {
  constructor(actions, args) {
    /**
     * command name
     * @type {string}
     */
    this.name = actions.name;

    /**
     * arguments
     * @type {Array}
     */
    this.args = args;

    /**
     * Execute function
     * @type {function}
     */
    this.execute = actions.execute;

    /**
     * Undo function
     * @type {function}
     */
    this.undo = actions.undo;

    /**
     * executeCallback
     * @type {function}
     */
    this.executeCallback = actions.executeCallback || null;

    /**
     * undoCallback
     * @type {function}
     */
    this.undoCallback = actions.undoCallback || null;

    /**
     * data for undo
     * @type {Object}
     */
    this.undoData = {};
  }

  /**
   * Execute action
   * @param {Object.<string, Component>} compMap - Components injection
   * @abstract
   */
  execute() {
    throw new Error(createMessage(errorTypes.UN_IMPLEMENTATION, 'execute'));
  }

  /**
   * Undo action
   * @param {Object.<string, Component>} compMap - Components injection
   * @abstract
   */
  undo() {
    throw new Error(createMessage(errorTypes.UN_IMPLEMENTATION, 'undo'));
  }

  /**
   * command for redo if undoData exists
   * @returns {boolean} isRedo
   */
  get isRedo() {
    if (typeof this._isRedo === 'boolean') {
      return this._isRedo;
    }

    return Object.keys(this.undoData).length > 0;
  }

  set isRedo(val) {
    this._isRedo = val;
  }

  /**
   * Set undoData action
   * @param {Object} undoData - maked undo data
   * @param {Object} cachedUndoDataForSilent - cached undo data
   * @param {boolean} isSilent - is silent execution or not
   * @returns {Object} cachedUndoDataForSilent
   */
  setUndoData(undoData, cachedUndoDataForSilent, isSilent) {
    if (cachedUndoDataForSilent) {
      undoData = cachedUndoDataForSilent;
    }

    if (!isSilent) {
      extend(this.undoData, undoData);
      cachedUndoDataForSilent = null;
    } else if (!cachedUndoDataForSilent) {
      cachedUndoDataForSilent = undoData;
    }

    return cachedUndoDataForSilent;
  }

  /**
   * Set undoData scoped per Graphics instance for silent/preview commands
   * @param {Graphics} graphics - Graphics instance
   * @param {string} commandName - Command name key
   * @param {Object} undoData - Captured undo data
   * @param {boolean} isSilent - Whether command is silent
   * @returns {Object} Effective undo data
   */
  setUndoDataForGraphics(graphics, commandName, undoData, isSilent) {
    let cache = silentUndoCacheMap.get(graphics);
    if (!cache) {
      cache = {};
      silentUndoCacheMap.set(graphics, cache);
    }

    const cached = cache[commandName] || null;
    const effective = cached || undoData;

    if (!isSilent) {
      extend(this.undoData, effective);
      delete cache[commandName];
    } else if (!cached) {
      cache[commandName] = undoData;
    }

    return effective;
  }

  /**
   * Attach execute callabck
   * @param {function} callback - Callback after execution
   * @returns {Command} this
   */
  setExecuteCallback(callback) {
    this.executeCallback = callback;

    return this;
  }

  /**
   * Attach undo callback
   * @param {function} callback - Callback after undo
   * @returns {Command} this
   */
  setUndoCallback(callback) {
    this.undoCallback = callback;

    return this;
  }
}

export default Command;
