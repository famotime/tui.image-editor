import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';
import { findLayerTarget } from '@/helper/layerCommandHelper';

function getBoundingUnion(objects) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  objects.forEach((obj) => {
    if (obj.setCoords) {
      obj.setCoords();
    }
    const r = obj.getBoundingRect
      ? obj.getBoundingRect(true, true)
      : {
          left: obj.left || 0,
          top: obj.top || 0,
          width: (obj.width || 1) * (obj.scaleX || 1),
          height: (obj.height || 1) * (obj.scaleY || 1),
        };
    minX = Math.min(minX, r.left);
    minY = Math.min(minY, r.top);
    maxX = Math.max(maxX, r.left + r.width);
    maxY = Math.max(maxY, r.top + r.height);
  });

  return {
    left: isFinite(minX) ? minX : 0,
    top: isFinite(minY) ? minY : 0,
    width: isFinite(maxX) ? Math.max(1, Math.ceil(maxX - minX)) : 1,
    height: isFinite(maxY) ? Math.max(1, Math.ceil(maxY - minY)) : 1,
  };
}

function renderSingleObject(obj, ctx) {
  if (obj.visible === false || !obj.render) {
    return;
  }
  try {
    obj.render(ctx);
  } catch (err) {
    if (err && err.name === 'SecurityError') {
      throw err;
    }
    // Ignore mock element draw errors in headless tests
  }
}

function assertCanvasReadable(canvasEl) {
  if (!canvasEl || !canvasEl.toDataURL) {
    return;
  }
  try {
    canvasEl.toDataURL('image/png');
  } catch (err) {
    if (err && err.name === 'SecurityError') {
      throw err;
    }
  }
}

function renderObjectsToImage(objects, layerName) {
  const union = getBoundingUnion(objects);
  let canvasEl = null;

  if (typeof document !== 'undefined') {
    canvasEl = document.createElement('canvas');
    canvasEl.width = union.width;
    canvasEl.height = union.height;
    const ctx = canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (ctx) {
      ctx.save();
      ctx.translate(-union.left, -union.top);
      objects.forEach((obj) => renderSingleObject(obj, ctx));
      ctx.restore();
      assertCanvasReadable(canvasEl);
    }
  }

  const merged = new fabric.Image(canvasEl, {
    originX: 'left',
    originY: 'top',
    left: union.left,
    top: union.top,
    width: union.width,
    height: union.height,
    selectable: true,
    evented: true,
  });
  merged.layerName = layerName;

  return merged;
}

const command = {
  name: commandNames.MERGE_LAYERS,

  /**
   * Merge layers ('mergeDown' | 'mergeVisible') into a single fabric.Image layer
   * @param {Graphics} graphics - Graphics instance
   * @param {string} actionType - 'mergeDown' | 'mergeVisible'
   * @param {Object} [payload] - { targetId }
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, actionType, payload = {}) {
    const canvas = graphics ? graphics.getCanvas() : null;
    if (!canvas) {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    const allObjects = canvas.getObjects();
    const manageable = allObjects.filter(isManageableLayerObject);
    let targets = [];
    let label = 'Merged Layer';

    if (actionType === 'mergeDown') {
      const topObj = findLayerTarget(graphics, payload.targetId, false);
      const idx = topObj ? manageable.indexOf(topObj) : -1;
      if (idx <= 0) {
        return Promise.reject(rejectMessages.invalidParameters);
      }
      targets = [manageable[idx - 1], topObj];
      label = topObj.layerName || 'Merged Layer';
    } else if (actionType === 'mergeVisible') {
      targets = manageable.filter((obj) => obj.visible !== false);
      if (targets.length < 2) {
        return Promise.reject(rejectMessages.invalidParameters);
      }
      label = 'Merged Visible';
    } else {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    if (canvas.discardActiveObject) {
      canvas.discardActiveObject();
    }

    const captured = targets.map((obj) => ({ obj, index: allObjects.indexOf(obj) }));
    const insertIndex = Math.max(0, Math.min(...captured.map((c) => c.index)));
    let mergedImg;
    try {
      mergedImg = renderObjectsToImage(targets, label);
    } catch (err) {
      return Promise.reject(err);
    }

    this.undoData = {
      captured,
      mergedImg,
    };

    targets.forEach((obj) => canvas.remove(obj));
    canvas.add(mergedImg);
    canvas.moveTo(mergedImg, insertIndex);
    graphics._addFabricObject(mergedImg);
    graphics.createObjectProperties(mergedImg);
    canvas.setActiveObject(mergedImg);
    canvas.renderAll();

    return Promise.resolve(graphics.createObjectProperties(mergedImg));
  },

  /**
   * Undo merged layer back into original separate layers
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    if (!graphics || !this.undoData) {
      return Promise.resolve();
    }
    const canvas = graphics.getCanvas();
    const { captured, mergedImg } = this.undoData;

    if (mergedImg) {
      canvas.remove(mergedImg);
    }
    captured
      .slice()
      .sort((a, b) => a.index - b.index)
      .forEach(({ obj, index }) => {
        canvas.add(obj);
        canvas.moveTo(obj, index);
        graphics._addFabricObject(obj);
      });
    canvas.renderAll();

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
