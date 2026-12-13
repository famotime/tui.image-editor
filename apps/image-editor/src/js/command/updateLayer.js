import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTarget } from '@/helper/layerCommandHelper';

const LOCK_PROPS = [
  'locked',
  '__isLayerLocked',
  'selectable',
  'evented',
  'lockMovementX',
  'lockMovementY',
  'lockRotation',
  'lockScalingX',
  'lockScalingY',
];

function captureLockState(target) {
  return LOCK_PROPS.reduce((state, prop) => {
    state[prop] = target[prop];

    return state;
  }, {});
}

function buildLockState(locked) {
  return {
    locked,
    __isLayerLocked: locked,
    selectable: !locked,
    evented: !locked,
    lockMovementX: locked,
    lockMovementY: locked,
    lockRotation: locked,
    lockScalingX: locked,
    lockScalingY: locked,
  };
}

function discardIfActive(canvas, target) {
  if (canvas.getActiveObject() === target) {
    canvas.discardActiveObject();
  }
}

function executeVisibility(graphics, objectId, { visible }, undoData) {
  const target = findLayerTarget(graphics, objectId);
  if (!target) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();
  undoData.prevVisible = target.visible;
  target.set('visible', visible);
  if (!visible) {
    discardIfActive(canvas, target);
  }
  canvas.renderAll();

  return Promise.resolve();
}

function executeLock(graphics, objectId, { locked }, undoData) {
  const target = findLayerTarget(graphics, objectId, false);
  if (!target) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();
  undoData.prevLockState = captureLockState(target);
  target.set(buildLockState(Boolean(locked)));
  if (locked) {
    discardIfActive(canvas, target);
  }
  canvas.renderAll();

  return Promise.resolve();
}

function executeRename(graphics, objectId, { name }, undoData) {
  const target = findLayerTarget(graphics, objectId);
  if (!target) {
    return Promise.reject(rejectMessages.noObject);
  }
  undoData.prevName = target.layerName;
  target.layerName = name;

  return Promise.resolve();
}

function executeBlendMode(graphics, objectId, { blendMode }, undoData) {
  const target = findLayerTarget(graphics, objectId);
  if (!target) {
    return Promise.reject(rejectMessages.noObject);
  }
  undoData.prevBlendMode = target.globalCompositeOperation || 'source-over';
  target.set('globalCompositeOperation', blendMode || 'source-over');
  graphics.getCanvas().renderAll();

  return Promise.resolve();
}

function executeUnlockBackground(graphics, payload, undoData) {
  const canvas = graphics.getCanvas();
  const bgObj = canvas.backgroundImage || graphics.getCanvasImage();
  if (!bgObj) {
    return Promise.reject(rejectMessages.loadImage);
  }
  const prevImageName = graphics.getImageName();
  undoData.bgObj = bgObj;
  undoData.prevImageName = prevImageName;
  undoData.prevState = {
    selectable: bgObj.selectable,
    evented: bgObj.evented,
    lockMovementX: bgObj.lockMovementX,
    lockMovementY: bgObj.lockMovementY,
    layerName: bgObj.layerName,
  };

  canvas.backgroundImage = null;
  bgObj.set({ selectable: true, evented: true, lockMovementX: false, lockMovementY: false });
  bgObj.layerName = payload.defaultName || prevImageName || 'Background';
  graphics.setCanvasImage('', null);
  canvas.add(bgObj);
  canvas.moveTo(bgObj, 0);
  graphics.createObjectProperties(bgObj);
  canvas.setActiveObject(bgObj);
  canvas.renderAll();

  return Promise.resolve();
}

function executeRemoveBackground(graphics, undoData) {
  const canvas = graphics.getCanvas();
  const bgObj = canvas.backgroundImage || graphics.getCanvasImage();
  if (!bgObj) {
    return Promise.resolve();
  }
  undoData.bgObj = bgObj;
  undoData.prevImageName = graphics.getImageName();
  canvas.backgroundImage = null;
  graphics.setCanvasImage('', null);
  canvas.renderAll();

  return Promise.resolve();
}

function executeClone(graphics, objectId, undoData) {
  const target = findLayerTarget(graphics, objectId);
  if (!target) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();

  if (undoData.cloned) {
    if (!graphics.contains(undoData.cloned)) {
      canvas.add(undoData.cloned);
      canvas.setActiveObject(undoData.cloned);
      canvas.renderAll();
    }

    return Promise.resolve(graphics.createObjectProperties(undoData.cloned));
  }

  return new Promise((resolve) => {
    target.clone((cloned) => {
      cloned.set({
        left: target.left + 20,
        top: target.top + 20,
        evented: true,
        selectable: true,
      });
      cloned.layerName = `${target.layerName || target.type || 'Object'} Copy`;
      undoData.cloned = cloned;
      canvas.add(cloned);
      const props = graphics.createObjectProperties(cloned);
      canvas.setActiveObject(cloned);
      canvas.renderAll();
      resolve(props);
    });
  });
}

const command = {
  name: commandNames.UPDATE_LAYER,

  /**
   * Execute an undoable layer update action
   * @param {Graphics} graphics - Graphics instance
   * @param {string} action - Action type
   * @param {number|string} objectId - Target object id or 'background'
   * @param {Object} [payload] - Action payload
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, action, objectId, payload = {}) {
    this.undoData.action = action;
    this.undoData.objectId = objectId;

    switch (action) {
      case 'visibility':
        return executeVisibility(graphics, objectId, payload, this.undoData);
      case 'lock':
        return executeLock(graphics, objectId, payload, this.undoData);
      case 'rename':
        return executeRename(graphics, objectId, payload, this.undoData);
      case 'blendMode':
        return executeBlendMode(graphics, objectId, payload, this.undoData);
      case 'unlockBackground':
        return executeUnlockBackground(graphics, payload, this.undoData);
      case 'removeBackground':
        return executeRemoveBackground(graphics, this.undoData);
      case 'clone':
        return executeClone(graphics, objectId, this.undoData);
      default:
        return Promise.reject(rejectMessages.invalidParameters);
    }
  },

  /**
   * Undo layer update action
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  undo(graphics) {
    const { action, objectId } = this.undoData;
    const canvas = graphics.getCanvas();

    if (action === 'visibility') {
      const target = findLayerTarget(graphics, objectId);
      if (target) {
        target.set('visible', this.undoData.prevVisible);
        canvas.renderAll();
      }
    } else if (action === 'lock') {
      const target = findLayerTarget(graphics, objectId, false);
      if (target) {
        target.set(this.undoData.prevLockState);
        canvas.renderAll();
      }
    } else if (action === 'rename') {
      const target = findLayerTarget(graphics, objectId);
      if (target) {
        target.layerName = this.undoData.prevName;
      }
    } else if (action === 'blendMode') {
      const target = findLayerTarget(graphics, objectId);
      if (target) {
        target.set('globalCompositeOperation', this.undoData.prevBlendMode);
        canvas.renderAll();
      }
    } else if (action === 'unlockBackground' && this.undoData.bgObj) {
      const { bgObj, prevImageName, prevState } = this.undoData;
      canvas.remove(bgObj);
      bgObj.set(prevState);
      canvas.backgroundImage = bgObj;
      graphics.setCanvasImage(prevImageName, bgObj);
      canvas.renderAll();
    } else if (action === 'removeBackground' && this.undoData.bgObj) {
      const { bgObj, prevImageName } = this.undoData;
      canvas.backgroundImage = bgObj;
      graphics.setCanvasImage(prevImageName, bgObj);
      canvas.renderAll();
    } else if (action === 'clone' && this.undoData.cloned) {
      graphics.remove(this.undoData.cloned);
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
