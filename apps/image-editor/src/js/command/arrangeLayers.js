import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import {
  computeAlignDeltas,
  computeStitchLayout,
  moveObjectBoundingTopLeft,
  resolveArrangeTargets,
} from '@/helper/stitchHelper';

function captureLayerStates(objects) {
  return objects.map((obj) => ({
    obj,
    left: obj.left,
    top: obj.top,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
  }));
}

function restoreLayerStates(states = []) {
  states.forEach(({ obj, left, top, scaleX, scaleY }) => {
    obj.set({ left, top, scaleX, scaleY });
    if (obj.setCoords) {
      obj.setCoords();
    }
  });
}

function restoreSelection(canvas, targets) {
  if (!canvas || !canvas.setActiveObject || !Array.isArray(targets)) {
    return;
  }
  const selectable = targets.filter((obj) => obj && obj.selectable !== false);
  if (selectable.length === 1) {
    canvas.setActiveObject(selectable[0]);
  } else if (selectable.length > 1 && fabric && fabric.ActiveSelection) {
    canvas.setActiveObject(new fabric.ActiveSelection(selectable, { canvas }));
  }
}

const command = {
  name: commandNames.ARRANGE_LAYERS,

  /**
   * Execute stitch or align arrangement with full undo support
   * @param {Graphics} graphics - Graphics instance
   * @param {string} actionType - 'stitch' | 'align'
   * @param {Object} [options] - Arrangement options
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, actionType, options = {}) {
    const canvas = graphics ? graphics.getCanvas() : null;
    if (!canvas) {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    const isStitch = actionType === 'stitch';
    const targets = resolveArrangeTargets(canvas, options.targetIds, isStitch);
    if (targets.length === 0) {
      return Promise.reject(rejectMessages.noObject);
    }

    // Discard ActiveSelection temporarily so object coordinates are in world canvas space
    const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
    const hadMultiSelection = Boolean(active && active.type === 'activeSelection');
    if (hadMultiSelection) {
      canvas.discardActiveObject();
    }

    const prevArtboard = graphics.getArtboard ? graphics.getArtboard() : graphics.getCanvasSize();
    this.undoData = {
      prevStates: captureLayerStates(targets),
      prevArtboard: { ...prevArtboard },
    };

    if (isStitch) {
      const layout = computeStitchLayout(targets, options);
      if (!layout) {
        return Promise.resolve();
      }

      layout.placements.forEach(({ obj, targetLeft, targetTop, scaleX, scaleY }) => {
        obj.set({ scaleX, scaleY });
        if (obj.setCoords) {
          obj.setCoords();
        }
        moveObjectBoundingTopLeft(obj, targetLeft, targetTop);
      });

      if (options.fitArtboard !== false && graphics.setArtboardDimension) {
        graphics.setArtboardDimension({
          width: layout.artboardWidth,
          height: layout.artboardHeight,
        });
        graphics.adjustCanvasDimension();
      }
      restoreSelection(canvas, targets);
      canvas.renderAll();

      return Promise.resolve({
        width: layout.artboardWidth,
        height: layout.artboardHeight,
      });
    }

    if (actionType === 'align') {
      const artboard = graphics.getCanvasSize ? graphics.getCanvasSize() : prevArtboard;
      const deltas = computeAlignDeltas(targets, options.alignType, artboard);
      deltas.forEach(({ obj, dx, dy }) => {
        obj.set({
          left: (obj.left || 0) + dx,
          top: (obj.top || 0) + dy,
        });
        if (obj.setCoords) {
          obj.setCoords();
        }
      });
      if (hadMultiSelection) {
        restoreSelection(canvas, targets);
      }
      canvas.renderAll();

      return Promise.resolve();
    }

    return Promise.reject(rejectMessages.invalidParameters);
  },

  /**
   * Undo stitch or align arrangement
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    if (!graphics || !this.undoData) {
      return Promise.resolve();
    }
    const canvas = graphics.getCanvas();
    const { prevStates, prevArtboard } = this.undoData;

    if (canvas && canvas.discardActiveObject) {
      canvas.discardActiveObject();
    }
    restoreLayerStates(prevStates);

    if (graphics.setArtboardDimension && prevArtboard) {
      graphics.setArtboardDimension({
        width: prevArtboard.width,
        height: prevArtboard.height,
      });
      if (prevArtboard.width > 0 && prevArtboard.height > 0) {
        graphics.adjustCanvasDimension();
      }
    }
    if (canvas) {
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
