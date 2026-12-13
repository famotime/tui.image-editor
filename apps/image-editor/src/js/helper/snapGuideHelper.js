import { isManageableLayerObject } from '@/helper/artboardClipHelper';
import { getCanvasDisplayScale } from '@/helper/selectionStyleHelper';

const BASE_SCREEN_SNAP_THRESHOLD = 5;
const GUIDE_COLOR = '#ff4d4f';
const ARTBOARD_GUIDE_COLOR = '#38a1ff';

/**
 * Get object axis-aligned bounding box in canvas coordinates
 * @param {fabric.Object} obj - Fabric object
 * @returns {{left: number, top: number, width: number, height: number, right: number, bottom: number, centerX: number, centerY: number}}
 */
export function getObjectSnapBounds(obj) {
  if (obj.setCoords) {
    obj.setCoords();
  }
  const rect = obj.getBoundingRect
    ? obj.getBoundingRect(true, true)
    : {
        left: obj.left || 0,
        top: obj.top || 0,
        width: (obj.width || 0) * (obj.scaleX || 1),
        height: (obj.height || 0) * (obj.scaleY || 1),
      };

  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
  };
}

/**
 * Collect vertical and horizontal snap target lines from artboard and sibling layers
 * @param {fabric.Canvas} canvas - Fabric canvas
 * @param {fabric.Object} activeObj - Currently moving/resizing object
 * @param {{width: number, height: number}} artboard - Artboard dimensions
 * @returns {{vertical: Array, horizontal: Array}}
 */
export function collectSnapTargets(canvas, activeObj, artboard) {
  const vertical = [];
  const horizontal = [];

  if (artboard && artboard.width > 0 && artboard.height > 0) {
    vertical.push(
      { pos: 0, start: 0, end: artboard.height, source: 'artboard' },
      { pos: artboard.width / 2, start: 0, end: artboard.height, source: 'artboard' },
      { pos: artboard.width, start: 0, end: artboard.height, source: 'artboard' }
    );
    horizontal.push(
      { pos: 0, start: 0, end: artboard.width, source: 'artboard' },
      { pos: artboard.height / 2, start: 0, end: artboard.width, source: 'artboard' },
      { pos: artboard.height, start: 0, end: artboard.width, source: 'artboard' }
    );
  }

  if (canvas && canvas.getObjects) {
    canvas.getObjects().forEach((obj) => {
      if (obj === activeObj || !isManageableLayerObject(obj) || obj.visible === false) {
        return;
      }
      if (activeObj && activeObj._objects && activeObj._objects.indexOf(obj) !== -1) {
        return;
      }
      const b = getObjectSnapBounds(obj);
      vertical.push(
        { pos: b.left, start: b.top, end: b.bottom, source: 'layer' },
        { pos: b.centerX, start: b.top, end: b.bottom, source: 'layer' },
        { pos: b.right, start: b.top, end: b.bottom, source: 'layer' }
      );
      horizontal.push(
        { pos: b.top, start: b.left, end: b.right, source: 'layer' },
        { pos: b.centerY, start: b.left, end: b.right, source: 'layer' },
        { pos: b.bottom, start: b.left, end: b.right, source: 'layer' }
      );
    });
  }

  return { vertical, horizontal };
}

/**
 * Find best snap candidate along one axis
 * @param {Array.<number>} movingEdges - [start, center, end]
 * @param {Array.<Object>} candidates - Snap target lines
 * @param {number} threshold - Max snap distance in canvas px
 * @param {number} spanStart - Moving object's perpendicular start coord
 * @param {number} spanEnd - Moving object's perpendicular end coord
 * @returns {{delta: number, guide: Object}|null}
 */
function findBestAxisSnap(movingEdges, candidates, threshold, spanStart, spanEnd) {
  let bestDist = threshold + 0.001;
  let bestDelta = 0;
  let bestTarget = null;

  movingEdges.forEach((edgeVal) => {
    candidates.forEach((target) => {
      const dist = Math.abs(target.pos - edgeVal);
      if (dist < bestDist) {
        bestDist = dist;
        bestDelta = target.pos - edgeVal;
        bestTarget = target;
      }
    });
  });

  if (!bestTarget) {
    return null;
  }

  return {
    delta: bestDelta,
    guide: {
      pos: bestTarget.pos,
      start: Math.min(spanStart, bestTarget.start),
      end: Math.max(spanEnd, bestTarget.end),
      source: bestTarget.source,
    },
  };
}

/**
 * Compute snap adjustment and visual guides for a moving bounding box
 * @param {{left: number, top: number, right: number, bottom: number, centerX: number, centerY: number}} bounds - Moving bounds
 * @param {{vertical: Array, horizontal: Array}} targets - Snap target lines
 * @param {number} [threshold=5] - Snap distance threshold
 * @returns {{dx: number, dy: number, guides: Array}}
 */
export function computeSnapAdjustment(bounds, targets, threshold = BASE_SCREEN_SNAP_THRESHOLD) {
  const xSnap = findBestAxisSnap(
    [bounds.left, bounds.centerX, bounds.right],
    targets.vertical || [],
    threshold,
    bounds.top,
    bounds.bottom
  );
  const ySnap = findBestAxisSnap(
    [bounds.top, bounds.centerY, bounds.bottom],
    targets.horizontal || [],
    threshold,
    bounds.left,
    bounds.right
  );

  const guides = [];
  if (xSnap) {
    guides.push({ axis: 'x', ...xSnap.guide });
  }
  if (ySnap) {
    guides.push({ axis: 'y', ...ySnap.guide });
  }

  return {
    dx: xSnap ? xSnap.delta : 0,
    dy: ySnap ? ySnap.delta : 0,
    guides,
  };
}

/**
 * Smart magnetic snap guide controller attached to a Fabric canvas
 * @class
 */
export class SnapGuideController {
  /**
   * @param {Graphics} graphics - Graphics instance
   */
  constructor(graphics) {
    this._graphics = graphics;
    this._enabled = true;
    this._suspended = false;
    this._guides = [];
    this._canvas = null;

    this._onObjectMoving = this._handleObjectMoving.bind(this);
    this._onClearGuides = this.clearGuides.bind(this);
    this._onAfterRender = this._renderGuides.bind(this);
  }

  /**
   * Enable or disable smart snapping
   * @param {boolean} enabled - Snap enabled state
   */
  setEnabled(enabled) {
    this._enabled = Boolean(enabled);
    if (!this._enabled) {
      this.clearGuides();
    }
  }

  /**
   * Whether smart snapping is enabled
   * @returns {boolean}
   */
  isEnabled() {
    return this._enabled;
  }

  /**
   * Suspend guide drawing during export
   * @param {boolean} suspended - Suspend flag
   */
  setSuspended(suspended) {
    this._suspended = Boolean(suspended);
  }

  /**
   * Attach to a Fabric canvas
   * @param {fabric.Canvas} canvas - Fabric canvas
   */
  attach(canvas) {
    if (!canvas || this._canvas === canvas) {
      return;
    }
    this.detach();
    this._canvas = canvas;
    canvas.on({
      'object:moving': this._onObjectMoving,
      'object:modified': this._onClearGuides,
      'mouse:up': this._onClearGuides,
      'selection:cleared': this._onClearGuides,
      'after:render': this._onAfterRender,
    });
  }

  /**
   * Detach from Fabric canvas
   */
  detach() {
    if (this._canvas && this._canvas.off) {
      this._canvas.off({
        'object:moving': this._onObjectMoving,
        'object:modified': this._onClearGuides,
        'mouse:up': this._onClearGuides,
        'selection:cleared': this._onClearGuides,
        'after:render': this._onAfterRender,
      });
    }
    this._canvas = null;
    this._guides = [];
  }

  /**
   * Clear active guide lines
   */
  clearGuides() {
    if (this._guides.length > 0) {
      this._guides = [];
      if (this._canvas && this._canvas.requestRenderAll) {
        this._canvas.requestRenderAll();
      }
    }
  }

  /**
   * Handle object:moving and snap target to nearby edges/centers
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _handleObjectMoving(fEvent) {
    const target = fEvent ? fEvent.target : null;
    const event = fEvent ? fEvent.e : null;

    if (
      !this._enabled ||
      this._suspended ||
      !target ||
      !isManageableLayerObject(target) ||
      (event && event.altKey)
    ) {
      this._guides = [];

      return;
    }

    const artboard = this._graphics.getCanvasSize ? this._graphics.getCanvasSize() : null;
    const bounds = getObjectSnapBounds(target);
    const targets = collectSnapTargets(this._canvas, target, artboard);
    const displayScale = getCanvasDisplayScale(this._canvas);
    const threshold = BASE_SCREEN_SNAP_THRESHOLD / Math.max(0.1, displayScale);

    const { dx, dy, guides } = computeSnapAdjustment(bounds, targets, threshold);
    if (dx || dy) {
      target.set({
        left: (target.left || 0) + dx,
        top: (target.top || 0) + dy,
      });
      if (target.setCoords) {
        target.setCoords();
      }
    }
    this._guides = guides;
  }

  /**
   * Draw active alignment guides on canvas context after render
   * @private
   */
  _renderGuides() {
    if (this._suspended || !this._canvas || this._guides.length === 0) {
      return;
    }
    const ctx = this._canvas.contextContainer;
    if (!ctx) {
      return;
    }

    const displayScale = getCanvasDisplayScale(this._canvas);
    const lineWidth = Math.max(0.5, 1 / displayScale);

    ctx.save();
    if (this._canvas.viewportTransform) {
      const [a, b, c, d, e, f] = this._canvas.viewportTransform;
      ctx.transform(a, b, c, d, e, f);
    }
    ctx.lineWidth = lineWidth;

    this._guides.forEach((guide) => {
      ctx.beginPath();
      ctx.strokeStyle = guide.source === 'artboard' ? ARTBOARD_GUIDE_COLOR : GUIDE_COLOR;
      if (ctx.setLineDash) {
        ctx.setLineDash([4 * lineWidth, 3 * lineWidth]);
      }
      if (guide.axis === 'x') {
        ctx.moveTo(guide.pos, guide.start);
        ctx.lineTo(guide.pos, guide.end);
      } else {
        ctx.moveTo(guide.start, guide.pos);
        ctx.lineTo(guide.end, guide.pos);
      }
      ctx.stroke();
    });

    ctx.restore();
  }

  /**
   * Destroy snap guide controller
   */
  destroy() {
    this.detach();
    this._graphics = null;
  }
}
