import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { calcLayersBoundingBox, isManageableLayerObject } from '@/helper/artboardClipHelper';
import {
  applyNonDestructiveCrop,
  computeAlignDeltas,
  computeStitchLayout,
  computeTrimOverlapPlan,
  getSelectedImageLayers,
  moveObjectBoundingTopLeft,
  resolveArrangeTargets,
} from '@/helper/stitchHelper';

function captureLayerStates(objects) {
  return objects.map((obj) => {
    const state = {
      obj,
      left: obj.left,
      top: obj.top,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
    };
    if (obj.type === 'image') {
      state.cropX = obj.cropX || 0;
      state.cropY = obj.cropY || 0;
      state.width = obj.width;
      state.height = obj.height;
      state.stroke = obj.stroke || null;
      state.strokeWidth = obj.strokeWidth || 0;
      state.strokeUniform = Boolean(obj.strokeUniform);
    }

    return state;
  });
}

function restoreLayerStates(states = []) {
  states.forEach((state) => {
    const { obj, left, top, scaleX, scaleY } = state;
    const props = { left, top, scaleX, scaleY };
    if (typeof state.cropX === 'number') {
      props.cropX = state.cropX;
      props.cropY = state.cropY;
      props.width = state.width;
      props.height = state.height;
      props.stroke = state.stroke;
      props.strokeWidth = state.strokeWidth;
      props.strokeUniform = state.strokeUniform;
    }
    obj.set(props);
    if (obj.setCoords) {
      obj.setCoords();
    }
  });
}

function releaseSelection(canvas) {
  if (!canvas || !canvas.getActiveObject) {
    return { selected: [], hadMultiSelection: false };
  }
  const active = canvas.getActiveObject();
  if (!active) {
    return { selected: [], hadMultiSelection: false };
  }
  if (active.type === 'activeSelection' && active.getObjects) {
    const selected = active.getObjects().slice();
    canvas.discardActiveObject();

    return { selected, hadMultiSelection: true };
  }

  return {
    selected: isManageableLayerObject(active) ? [active] : [],
    hadMultiSelection: false,
  };
}

function restoreSelection(canvas, targets) {
  if (!canvas || !canvas.setActiveObject || !Array.isArray(targets)) {
    return;
  }
  const selectable = targets.filter(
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

function fitArtboardToVisibleLayers(graphics, canvas, fallbackArtboard) {
  const bbox = calcLayersBoundingBox(canvas, true);
  if (!bbox) {
    return fallbackArtboard;
  }
  const width = Math.max(1, Math.ceil(bbox.width));
  const height = Math.max(1, Math.ceil(bbox.height));

  canvas.getObjects().forEach((obj) => {
    if (!isManageableLayerObject(obj)) {
      return;
    }
    obj.set({
      left: (obj.left || 0) - bbox.left,
      top: (obj.top || 0) - bbox.top,
    });
    if (obj.setCoords) {
      obj.setCoords();
    }
  });

  if (graphics.setArtboardDimension) {
    graphics.setArtboardDimension({ width, height });
    resetZoomIfNeeded(graphics, canvas);
    graphics.adjustCanvasDimension();
  }

  return { width, height };
}

function executeStitch(graphics, canvas, targets, options) {
  const layout = computeStitchLayout(targets, options);
  if (!layout) {
    return Promise.resolve();
  }

  layout.placements.forEach(({ obj, targetLeft, targetTop, scaleX, scaleY, crop }) => {
    if (crop) {
      applyNonDestructiveCrop(obj, crop);
    }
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
    resetZoomIfNeeded(graphics, canvas);
    graphics.adjustCanvasDimension();
  }
  restoreSelection(canvas, targets);
  canvas.renderAll();

  return Promise.resolve({
    width: layout.artboardWidth,
    height: layout.artboardHeight,
  });
}

function executeTrimOverlap({
  graphics,
  canvas,
  targets,
  selected,
  options,
  prevArtboard,
  undoData,
}) {
  const plan = computeTrimOverlapPlan(targets, options.axis || null);
  if (plan.status !== 'ready') {
    restoreSelection(canvas, selected);
    canvas.renderAll();

    return Promise.reject(rejectMessages.invalidParameters);
  }

  const allManageable = canvas.getObjects().filter(isManageableLayerObject);
  undoData.prevStates = captureLayerStates(allManageable);

  plan.operations.forEach((op) => {
    applyNonDestructiveCrop(op.obj, op);
    moveObjectBoundingTopLeft(op.obj, op.targetLeft, op.targetTop);
  });

  const nextArtboard =
    options.fitArtboard !== false
      ? fitArtboardToVisibleLayers(graphics, canvas, prevArtboard)
      : prevArtboard;

  restoreSelection(canvas, selected.length ? selected : targets);
  canvas.renderAll();

  return Promise.resolve({
    trimmed: true,
    axis: plan.axis,
    targetSize: plan.targetSize,
    width: nextArtboard.width,
    height: nextArtboard.height,
  });
}

function resolveCommandTargets(canvas, actionType, options) {
  if (actionType === 'border') {
    if (Array.isArray(options.targetIds) && options.targetIds.length > 0) {
      return resolveArrangeTargets(canvas, options.targetIds, true).filter(
        (obj) => obj.type === 'image'
      );
    }

    return getSelectedImageLayers(canvas);
  }

  return resolveArrangeTargets(
    canvas,
    options.targetIds,
    actionType === 'stitch' || actionType === 'trimOverlap'
  );
}

const command = {
  name: commandNames.ARRANGE_LAYERS,

  /**
   * Execute stitch, align, trimOverlap, or border arrangement with full undo support
   * @param {Graphics} graphics - Graphics instance
   * @param {string} actionType - 'stitch' | 'align' | 'trimOverlap' | 'border'
   * @param {Object} [options] - Arrangement options
   * @param {boolean} [isSilent=false] - Whether command is silent (preview)
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  execute(graphics, actionType, options = {}, isSilent = false) {
    const canvas = graphics ? graphics.getCanvas() : null;
    if (!canvas) {
      return Promise.reject(rejectMessages.invalidParameters);
    }

    const isStitch = actionType === 'stitch';
    const isTrimOverlap = actionType === 'trimOverlap';
    const isBorder = actionType === 'border';
    const targets = resolveCommandTargets(canvas, actionType, options);
    if (targets.length === 0) {
      return Promise.reject(rejectMessages.noObject);
    }

    // Discard ActiveSelection temporarily so object coordinates are in world canvas space
    const { selected, hadMultiSelection } = releaseSelection(canvas);

    const prevArtboard = graphics.getArtboard ? graphics.getArtboard() : graphics.getCanvasSize();
    if (!this.isRedo) {
      const undoData = {
        prevStates: captureLayerStates(targets),
        prevArtboard: { ...prevArtboard },
      };
      this.setUndoDataForGraphics(graphics, `${command.name}:${actionType}`, undoData, isSilent);
    }

    if (isStitch) {
      return executeStitch(graphics, canvas, targets, options);
    }

    if (isTrimOverlap) {
      return executeTrimOverlap({
        graphics,
        canvas,
        targets,
        selected,
        options,
        prevArtboard,
        undoData: this.undoData,
      });
    }

    if (isBorder) {
      const strokeProps = { strokeUniform: true };
      if (typeof options.strokeWidth === 'number') {
        strokeProps.strokeWidth = Math.max(0, options.strokeWidth);
      }
      if (typeof options.stroke === 'string') {
        strokeProps.stroke = options.stroke;
      }
      targets.forEach((obj) => {
        obj.set(strokeProps);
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
   * Undo stitch, align, or trimOverlap arrangement
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  undo(graphics) {
    if (!graphics || !this.undoData) {
      return Promise.resolve();
    }
    const canvas = graphics.getCanvas();
    const { prevStates, prevArtboard } = this.undoData;

    const { selected } = releaseSelection(canvas);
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
    restoreSelection(canvas, selected);
    if (canvas) {
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
