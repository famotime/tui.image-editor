import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { calcLayersBoundingBox, isManageableLayerObject } from '@/helper/artboardClipHelper';

function releaseSelectionForWorldOps(canvas) {
  if (!canvas || !canvas.getActiveObject) {
    return [];
  }
  const active = canvas.getActiveObject();
  if (!active) {
    return [];
  }
  if (active.type === 'activeSelection' && active.getObjects) {
    const selected = active.getObjects().slice();
    canvas.discardActiveObject();

    return selected;
  }

  return isManageableLayerObject(active) ? [active] : [];
}

function restoreSelection(canvas, objects) {
  if (!canvas || !canvas.setActiveObject || !Array.isArray(objects) || !objects.length) {
    return;
  }
  const selectable = objects.filter(
    (obj) => obj && obj.selectable !== false && (!canvas.contains || canvas.contains(obj))
  );
  if (selectable.length === 1) {
    canvas.setActiveObject(selectable[0]);
  } else if (selectable.length > 1 && fabric && fabric.ActiveSelection) {
    canvas.setActiveObject(new fabric.ActiveSelection(selectable, { canvas }));
  }
}

function resetZoomIfNeeded(graphics, canvas) {
  if (graphics && graphics.getZoomLevel && graphics.resetZoom && graphics.getZoomLevel() !== 1.0) {
    graphics.resetZoom();
  } else if (canvas && canvas.setViewportTransform) {
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  }
}

function shiftManageableObjects(canvas, offsetX, offsetY) {
  if (!canvas || (!offsetX && !offsetY)) {
    return;
  }
  canvas.getObjects().forEach((obj) => {
    if (!isManageableLayerObject(obj)) {
      return;
    }
    obj.set({
      left: (obj.left || 0) + offsetX,
      top: (obj.top || 0) + offsetY,
    });
    if (obj.setCoords) {
      obj.setCoords();
    }
  });
}

function captureObjectPositions(canvas) {
  if (!canvas) {
    return [];
  }

  return canvas
    .getObjects()
    .filter(isManageableLayerObject)
    .map((obj) => ({
      obj,
      left: obj.left,
      top: obj.top,
    }));
}

function restoreObjectPositions(positions = []) {
  positions.forEach(({ obj, left, top }) => {
    obj.set({ left, top });
    if (obj.setCoords) {
      obj.setCoords();
    }
  });
}

const command = {
  name: commandNames.UPDATE_ARTBOARD,

  /**
   * Execute artboard update action ('dimension' | 'background' | 'fitToLayers')
   * @param {Graphics} graphics - Graphics instance
   * @param {string} action - Action type
   * @param {Object} [payload] - Action payload
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, action, payload = {}) {
    if (!graphics) {
      return Promise.reject(rejectMessages.invalidParameters);
    }
    const canvas = graphics.getCanvas();
    const prevArtboard = graphics.getArtboard ? graphics.getArtboard() : graphics.getCanvasSize();

    this.undoData = {
      action,
      prevArtboard: { ...prevArtboard },
      prevPositions: captureObjectPositions(canvas),
    };

    if (action === 'dimension') {
      const selected = releaseSelectionForWorldOps(canvas);
      this.undoData.prevPositions = captureObjectPositions(canvas);
      const width = Math.max(1, Math.round(payload.width || prevArtboard.width || 1));
      const height = Math.max(1, Math.round(payload.height || prevArtboard.height || 1));
      const offsetX = payload.offsetX || 0;
      const offsetY = payload.offsetY || 0;

      shiftManageableObjects(canvas, offsetX, offsetY);
      graphics.setArtboardDimension({ width, height });
      graphics.adjustCanvasDimension();
      restoreSelection(canvas, selected);
      if (canvas) {
        canvas.renderAll();
      }

      return Promise.resolve({ width, height });
    }

    if (action === 'background') {
      const background = payload.background || 'transparent';
      graphics.setArtboardBackground(background);
      if (canvas) {
        canvas.renderAll();
      }

      return Promise.resolve({ background });
    }

    if (action === 'fitToLayers') {
      const selected = releaseSelectionForWorldOps(canvas);
      this.undoData.prevPositions = captureObjectPositions(canvas);
      const bbox = calcLayersBoundingBox(canvas, true);
      if (!bbox) {
        restoreSelection(canvas, selected);

        return Promise.resolve(prevArtboard);
      }

      const width = Math.max(1, Math.ceil(bbox.width));
      const height = Math.max(1, Math.ceil(bbox.height));
      shiftManageableObjects(canvas, -bbox.left, -bbox.top);
      graphics.setArtboardDimension({ width, height });
      resetZoomIfNeeded(graphics, canvas);
      graphics.adjustCanvasDimension();
      restoreSelection(canvas, selected);
      if (canvas) {
        canvas.renderAll();
      }

      return Promise.resolve({ width, height });
    }

    return Promise.reject(rejectMessages.invalidParameters);
  },

  /**
   * Undo artboard update
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    if (!graphics || !this.undoData) {
      return Promise.resolve();
    }
    const canvas = graphics.getCanvas();
    const { action, prevArtboard, prevPositions } = this.undoData;

    if (action === 'background') {
      graphics.setArtboardBackground(prevArtboard.background || 'transparent');
      if (canvas) {
        canvas.renderAll();
      }

      return Promise.resolve();
    }

    const selected = releaseSelectionForWorldOps(canvas);
    restoreObjectPositions(prevPositions);
    graphics.setArtboardDimension({
      width: prevArtboard.width,
      height: prevArtboard.height,
    });
    graphics.adjustCanvasDimension();
    restoreSelection(canvas, selected);
    if (canvas) {
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
