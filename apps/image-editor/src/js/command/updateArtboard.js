import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { calcLayersBoundingBox, isManageableLayerObject } from '@/helper/artboardClipHelper';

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
      const width = Math.max(1, Math.round(payload.width || prevArtboard.width || 1));
      const height = Math.max(1, Math.round(payload.height || prevArtboard.height || 1));
      const offsetX = payload.offsetX || 0;
      const offsetY = payload.offsetY || 0;

      shiftManageableObjects(canvas, offsetX, offsetY);
      graphics.setArtboardDimension({ width, height });
      graphics.adjustCanvasDimension();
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
      const bbox = calcLayersBoundingBox(canvas, true);
      if (!bbox) {
        return Promise.resolve(prevArtboard);
      }

      const width = Math.max(1, Math.round(bbox.width));
      const height = Math.max(1, Math.round(bbox.height));
      shiftManageableObjects(canvas, -bbox.left, -bbox.top);
      graphics.setArtboardDimension({ width, height });
      graphics.adjustCanvasDimension();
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

    restoreObjectPositions(prevPositions);
    graphics.setArtboardDimension({
      width: prevArtboard.width,
      height: prevArtboard.height,
    });
    graphics.adjustCanvasDimension();
    if (canvas) {
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
