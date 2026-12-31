import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { findLayerTargets } from '@/helper/layerCommandHelper';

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

function discardIfActive(canvas, targets) {
  const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
  if (!active) {
    return;
  }
  if (targets.indexOf(active) !== -1) {
    canvas.discardActiveObject();

    return;
  }
  if (active.type === 'activeSelection' && active.getObjects) {
    const activeObjs = active.getObjects();
    if (targets.some((t) => activeObjs.indexOf(t) !== -1)) {
      canvas.discardActiveObject();
    }
  }
}

function executeVisibility(graphics, objectId, { visible }, undoData) {
  const targets = findLayerTargets(graphics, objectId);
  if (!targets.length) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();
  undoData.prevVisibleMap = targets.map((t) => ({ target: t, visible: t.visible }));
  targets.forEach((t) => t.set('visible', visible));
  if (!visible) {
    discardIfActive(canvas, targets);
  }
  canvas.renderAll();

  return Promise.resolve();
}

function executeLock(graphics, objectId, { locked }, undoData) {
  const targets = findLayerTargets(graphics, objectId, false);
  if (!targets.length) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();
  undoData.prevLockMap = targets.map((t) => ({ target: t, lockState: captureLockState(t) }));
  const nextState = buildLockState(Boolean(locked));
  targets.forEach((t) => t.set(nextState));
  if (locked) {
    discardIfActive(canvas, targets);
  }
  canvas.renderAll();

  return Promise.resolve();
}

function executeRename(graphics, objectId, { name }, undoData) {
  const targets = findLayerTargets(graphics, objectId);
  if (!targets.length) {
    return Promise.reject(rejectMessages.noObject);
  }
  const isStrokeGroup =
    targets.length > 0 &&
    targets.every((t) => t.layerGroupId && String(t.layerGroupId) === String(objectId));
  undoData.isStrokeGroup = isStrokeGroup;
  undoData.prevNames = targets.map((t) => ({
    target: t,
    name: isStrokeGroup ? t.layerGroupLabel : t.layerName,
  }));
  targets.forEach((t) => {
    if (isStrokeGroup) {
      t.layerGroupLabel = name;
    } else {
      t.layerName = name;
    }
  });

  return Promise.resolve();
}

function executeBlendMode(graphics, objectId, { blendMode }, undoData) {
  const targets = findLayerTargets(graphics, objectId);
  if (!targets.length) {
    return Promise.reject(rejectMessages.noObject);
  }
  undoData.prevBlendModes = targets.map((t) => ({
    target: t,
    blendMode: t.globalCompositeOperation || 'source-over',
  }));
  targets.forEach((t) => t.set('globalCompositeOperation', blendMode || 'source-over'));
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
  graphics.setCanvasImage(prevImageName, null);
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
    return Promise.reject(rejectMessages.loadImage);
  }
  undoData.bgObj = bgObj;
  undoData.prevImageName = graphics.getImageName();
  canvas.backgroundImage = null;
  graphics.setCanvasImage('', null);
  canvas.renderAll();

  return Promise.resolve();
}

function executeClone(graphics, objectId, undoData) {
  const targets = findLayerTargets(graphics, objectId);
  if (!targets.length) {
    return Promise.reject(rejectMessages.noObject);
  }
  const canvas = graphics.getCanvas();

  if (undoData.clonedList && undoData.clonedList.length) {
    undoData.clonedList.forEach((cloned) => {
      if (!graphics.contains(cloned)) {
        canvas.add(cloned);
      }
    });
    canvas.setActiveObject(undoData.clonedList[undoData.clonedList.length - 1]);
    canvas.renderAll();

    return Promise.resolve(graphics.createObjectProperties(undoData.clonedList[0]));
  }

  const isStrokeGroup = targets.every(
    (t) => t.layerGroupId && String(t.layerGroupId) === String(objectId)
  );
  const newGroupId = isStrokeGroup
    ? `stroke-clone-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    : null;

  return Promise.all(
    targets.map(
      (target) =>
        new Promise((resolve) => {
          target.clone((cloned) => {
            cloned.set({
              left: target.left + 20,
              top: target.top + 20,
              evented: true,
              selectable: true,
            });
            if (isStrokeGroup) {
              cloned.layerGroupId = newGroupId;
              cloned.layerGroupLabel = `${target.layerGroupLabel || '涂鸦图层'} Copy`;
              if (target._isMosaicPath) {
                cloned._isMosaicPath = true;
              }
            } else {
              cloned.layerName = `${target.layerName || target.type || 'Object'} Copy`;
            }
            resolve(cloned);
          });
        })
    )
  ).then((clonedList) => {
    undoData.clonedList = clonedList;
    undoData.cloned = clonedList[0];
    clonedList.forEach((cloned) => {
      canvas.add(cloned);
      graphics.createObjectProperties(cloned);
    });
    canvas.setActiveObject(clonedList[clonedList.length - 1]);
    canvas.renderAll();

    return graphics.createObjectProperties(clonedList[0]);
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
    const { action } = this.undoData;
    const canvas = graphics.getCanvas();

    if (action === 'visibility' && this.undoData.prevVisibleMap) {
      this.undoData.prevVisibleMap.forEach(({ target, visible }) => {
        target.set('visible', visible);
      });
      canvas.renderAll();
    } else if (action === 'lock' && this.undoData.prevLockMap) {
      this.undoData.prevLockMap.forEach(({ target, lockState }) => {
        target.set(lockState);
      });
      canvas.renderAll();
    } else if (action === 'rename' && this.undoData.prevNames) {
      const propKey = this.undoData.isStrokeGroup ? 'layerGroupLabel' : 'layerName';
      this.undoData.prevNames.forEach(({ target, name }) => {
        target[propKey] = name;
      });
    } else if (action === 'blendMode' && this.undoData.prevBlendModes) {
      this.undoData.prevBlendModes.forEach(({ target, blendMode }) => {
        target.set('globalCompositeOperation', blendMode);
      });
      canvas.renderAll();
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
    } else if (action === 'clone') {
      const list = this.undoData.clonedList || (this.undoData.cloned ? [this.undoData.cloned] : []);
      list.forEach((cloned) => graphics.remove(cloned));
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
