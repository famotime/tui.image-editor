/**
 * Artboard boundary calculation, background styling, and ghost overflow overlay helper
 */

const GHOST_OVERFLOW_ALPHA = 0.32;

const INTERNAL_ZONE_TYPES = {
  cropzone: true,
  resizezone: true,
  compresszone: true,
};

/**
 * Determine whether a fabric object is a manageable layer (not an internal helper zone/guide)
 * @param {fabric.Object} obj - Fabric object
 * @returns {boolean}
 */
export function isManageableLayerObject(obj) {
  if (
    !obj ||
    obj.isCropzone ||
    obj.isResizezone ||
    obj.isCompresszone ||
    obj.isGuideObject ||
    INTERNAL_ZONE_TYPES[obj.type]
  ) {
    return false;
  }

  return !obj._isEraserPath;
}

/**
 * Compute union bounding box of all visible manageable objects on canvas
 * @param {fabric.Canvas} canvas - Fabric canvas
 * @param {boolean} [visibleOnly=true] - Whether to ignore hidden layers
 * @returns {{left: number, top: number, width: number, height: number}|null}
 */
export function calcLayersBoundingBox(canvas, visibleOnly = true) {
  if (!canvas || !canvas.getObjects) {
    return null;
  }

  const objects = canvas.getObjects().filter((obj) => {
    if (!isManageableLayerObject(obj)) {
      return false;
    }
    if (obj.type === 'path' && !obj.isIcon && obj.visible === false) {
      return false;
    }

    return !visibleOnly || obj.visible !== false;
  });

  if (objects.length === 0) {
    return null;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  objects.forEach((obj) => {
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

    minX = Math.min(minX, rect.left);
    minY = Math.min(minY, rect.top);
    maxX = Math.max(maxX, rect.left + rect.width);
    maxY = Math.max(maxY, rect.top + rect.height);
  });

  if (!isFinite(minX) || !isFinite(minY)) {
    return null;
  }

  return {
    left: minX,
    top: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Check whether an object bounding rect extends outside artboard bounds [0..w, 0..h]
 * @param {fabric.Object} obj - Fabric object
 * @param {{width: number, height: number}} artboard - Artboard dimensions
 * @returns {boolean}
 */
export function isObjectOverflowingArtboard(obj, artboard) {
  if (!obj || !artboard || artboard.width <= 0 || artboard.height <= 0) {
    return false;
  }
  if (!isManageableLayerObject(obj)) {
    return false;
  }

  const rect = obj.getBoundingRect
    ? obj.getBoundingRect(true, true)
    : {
        left: obj.left || 0,
        top: obj.top || 0,
        width: (obj.width || 0) * (obj.scaleX || 1),
        height: (obj.height || 0) * (obj.scaleY || 1),
      };

  const epsilon = 0.5;

  return (
    rect.left < -epsilon ||
    rect.top < -epsilon ||
    rect.left + rect.width > artboard.width + epsilon ||
    rect.top + rect.height > artboard.height + epsilon
  );
}

/**
 * Apply artboard background color or transparent checkerboard styling
 * @param {fabric.Canvas} canvas - Fabric canvas
 * @param {string} background - 'transparent' or CSS color string
 */
export function applyArtboardBackground(canvas, background) {
  if (!canvas) {
    return;
  }
  const isTransparent = !background || background === 'transparent';
  canvas.backgroundColor = isTransparent ? '' : background;

  if (canvas.wrapperEl && canvas.wrapperEl.classList) {
    canvas.wrapperEl.classList[isTransparent ? 'add' : 'remove']('tie-artboard-transparent');
  }
}

/**
 * Ghost overlay canvas rendered around the artboard when a selected/dragged object overflows
 * @class
 */
export class GhostOverflowOverlay {
  /**
   * @param {Graphics} graphics - Graphics instance
   */
  constructor(graphics) {
    this._graphics = graphics;
    this._overlayEl = null;
    this._suspended = false;
    this._boundUpdate = () => this.refresh();
    this._boundClear = () => this.clear();
    this._attachedCanvas = null;
  }

  /**
   * Attach listeners to fabric canvas
   * @param {fabric.Canvas} canvas - Fabric canvas
   */
  attach(canvas) {
    if (!canvas || this._attachedCanvas === canvas) {
      return;
    }
    this.detach();
    this._attachedCanvas = canvas;
    canvas.on({
      'selection:created': this._boundUpdate,
      'selection:updated': this._boundUpdate,
      'selection:cleared': this._boundClear,
      'object:moving': this._boundUpdate,
      'object:scaling': this._boundUpdate,
      'object:rotating': this._boundUpdate,
      'after:render': this._boundUpdate,
    });
  }

  /**
   * Detach listeners from fabric canvas
   */
  detach() {
    if (this._attachedCanvas && this._attachedCanvas.off) {
      this._attachedCanvas.off({
        'selection:created': this._boundUpdate,
        'selection:updated': this._boundUpdate,
        'selection:cleared': this._boundClear,
        'object:moving': this._boundUpdate,
        'object:scaling': this._boundUpdate,
        'object:rotating': this._boundUpdate,
        'after:render': this._boundUpdate,
      });
    }
    this._attachedCanvas = null;
  }

  /**
   * Suspend or resume overlay rendering (e.g., during export)
   * @param {boolean} suspended - Whether to hide ghost overlay
   */
  setSuspended(suspended) {
    this._suspended = Boolean(suspended);
    if (this._suspended) {
      this.clear();
    } else {
      this.refresh();
    }
  }

  /**
   * Ensure overlay canvas element is mounted inside align-wrap if DOM exists
   * @returns {HTMLCanvasElement|null}
   * @private
   */
  _ensureOverlayElement() {
    if (this._overlayEl) {
      return this._overlayEl;
    }
    const canvas = this._attachedCanvas;
    if (
      !canvas ||
      !canvas.wrapperEl ||
      !canvas.wrapperEl.closest ||
      typeof document === 'undefined'
    ) {
      return null;
    }
    const host =
      canvas.wrapperEl.closest('.tui-image-editor-align-wrap') ||
      canvas.wrapperEl.closest('.tui-image-editor-main');
    if (!host) {
      return null;
    }

    const el = document.createElement('canvas');
    el.className = 'tie-ghost-overflow-canvas';
    el.style.position = 'absolute';
    el.style.left = '0';
    el.style.top = '0';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '5';
    el.style.display = 'none';
    host.appendChild(el);
    this._overlayEl = el;

    return el;
  }

  /**
   * Clear and hide overlay
   */
  clear() {
    if (!this._overlayEl) {
      return;
    }
    const ctx = this._overlayEl.getContext ? this._overlayEl.getContext('2d') : null;
    if (ctx) {
      ctx.clearRect(0, 0, this._overlayEl.width, this._overlayEl.height);
    }
    this._overlayEl.style.display = 'none';
  }

  /**
   * Refresh ghost rendering for active overflowing object
   */
  // eslint-disable-next-line complexity
  refresh() {
    if (this._suspended || !this._attachedCanvas || !this._graphics) {
      this.clear();

      return;
    }

    const canvas = this._attachedCanvas;
    const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
    const artboard = this._graphics.getCanvasSize ? this._graphics.getCanvasSize() : null;

    if (!active || !isObjectOverflowingArtboard(active, artboard)) {
      this.clear();

      return;
    }

    const overlay = this._ensureOverlayElement();
    if (!overlay || !canvas.lowerCanvasEl || !canvas.lowerCanvasEl.getBoundingClientRect) {
      return;
    }

    const host = overlay.parentElement;
    if (!host || !host.getBoundingClientRect) {
      return;
    }

    const hostRect = host.getBoundingClientRect();
    const canvasRect = canvas.lowerCanvasEl.getBoundingClientRect();
    if (!hostRect.width || !hostRect.height || !canvasRect.width || !canvasRect.height) {
      this.clear();

      return;
    }

    overlay.width = Math.max(1, Math.round(hostRect.width));
    overlay.height = Math.max(1, Math.round(hostRect.height));
    overlay.style.display = 'block';

    const ctx = overlay.getContext ? overlay.getContext('2d') : null;
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const scaleX = canvasRect.width / artboard.width;
    const scaleY = canvasRect.height / artboard.height;
    const offsetX = canvasRect.left - hostRect.left;
    const offsetY = canvasRect.top - hostRect.top;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, overlay.width, overlay.height);
    // Punch out the artboard interior using even-odd fill rule so only exterior overflow renders
    ctx.rect(offsetX, offsetY, canvasRect.width, canvasRect.height);
    ctx.clip('evenodd');

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scaleX, scaleY);
    if (canvas.viewportTransform) {
      const [a, b, c, d, e, f] = canvas.viewportTransform;
      ctx.transform(a, b, c, d, e, f);
    }
    ctx.globalAlpha = GHOST_OVERFLOW_ALPHA;
    try {
      if (active.render) {
        active.render(ctx);
      }
    } catch (err) {
      // Ignore render issues in mock/cross-origin environments
    }

    const bound = active.getBoundingRect ? active.getBoundingRect(true, true) : null;
    if (bound) {
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#38a1ff';
      ctx.lineWidth = 1 / Math.max(scaleX, 0.1);
      ctx.setLineDash([4 / Math.max(scaleX, 0.1), 4 / Math.max(scaleX, 0.1)]);
      ctx.strokeRect(bound.left, bound.top, bound.width, bound.height);
    }
    ctx.restore();
    ctx.restore();
  }

  /**
   * Destroy overlay DOM and listeners
   */
  destroy() {
    this.detach();
    if (this._overlayEl && this._overlayEl.parentNode) {
      this._overlayEl.parentNode.removeChild(this._overlayEl);
    }
    this._overlayEl = null;
    this._graphics = null;
  }
}
