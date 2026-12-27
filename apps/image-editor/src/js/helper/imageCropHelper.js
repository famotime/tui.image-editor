import { fabric } from 'fabric';
import { clamp } from '@/basicUtil';
import { keyCodes } from '@/consts';

const MIN_CROP_SIZE = 4;
const EDGE_NAMES = ['ml', 'mr', 'mt', 'mb'];

/**
 * Resolve natural (uncropped) pixel size of a fabric.Image
 * @param {fabric.Image} img - Fabric image object
 * @returns {{width: number, height: number}}
 */
export function getImageNaturalSize(img) {
  if (!img) {
    return { width: 1, height: 1 };
  }

  if (img.__naturalWidth > 0 && img.__naturalHeight > 0) {
    return { width: img.__naturalWidth, height: img.__naturalHeight };
  }

  let naturalW = 0;
  let naturalH = 0;

  if (typeof img.getOriginalSize === 'function') {
    const orig = img.getOriginalSize();
    if (orig && orig.width > 0 && orig.height > 0) {
      naturalW = orig.width;
      naturalH = orig.height;
    }
  }

  if ((!naturalW || !naturalH) && img._element) {
    naturalW = img._element.naturalWidth || img._element.width || 0;
    naturalH = img._element.naturalHeight || img._element.height || 0;
  }

  if (!naturalW || !naturalH) {
    naturalW = (img.cropX || 0) + (img.width || 1);
    naturalH = (img.cropY || 0) + (img.height || 1);
  }

  img.__naturalWidth = Math.max(1, naturalW);
  img.__naturalHeight = Math.max(1, naturalH);

  return { width: img.__naturalWidth, height: img.__naturalHeight };
}

/**
 * Capture full crop & transform state of an image object
 * @param {fabric.Image} img - Fabric image
 * @returns {Object}
 */
export function captureImageCropState(img) {
  return {
    cropX: img.cropX || 0,
    cropY: img.cropY || 0,
    width: img.width || 1,
    height: img.height || 1,
    left: img.left || 0,
    top: img.top || 0,
    scaleX: img.scaleX || 1,
    scaleY: img.scaleY || 1,
    angle: img.angle || 0,
    flipX: Boolean(img.flipX),
    flipY: Boolean(img.flipY),
    originX: img.originX || 'left',
    originY: img.originY || 'top',
  };
}

/**
 * Compute clamped crop state when dragging an edge handle in image local space
 * @param {fabric.Image} img - Baseline image state
 * @param {string} edge - 'ml' | 'mr' | 'mt' | 'mb'
 * @param {number} deltaLocalX - Pointer delta along image local X axis (canvas px)
 * @param {number} deltaLocalY - Pointer delta along image local Y axis (canvas px)
 * @returns {{cropX: number, cropY: number, width: number, height: number, fixedOriginX: string, fixedOriginY: string}}
 */
// eslint-disable-next-line complexity
export function computeEdgeCropState(img, edge, deltaLocalX, deltaLocalY) {
  const natural = getImageNaturalSize(img);
  const scaleX = img.scaleX || 1;
  const scaleY = img.scaleY || 1;
  const cropX = img.cropX || 0;
  const cropY = img.cropY || 0;
  const width = img.width || 1;
  const height = img.height || 1;

  const dxSrc = ((img.flipX ? -1 : 1) * deltaLocalX) / scaleX;
  const dySrc = ((img.flipY ? -1 : 1) * deltaLocalY) / scaleY;
  const minW = Math.min(MIN_CROP_SIZE, natural.width);
  const minH = Math.min(MIN_CROP_SIZE, natural.height);

  let nextCropX = cropX;
  let nextCropY = cropY;
  let nextWidth = width;
  let nextHeight = height;
  let fixedOriginX = 'left';
  let fixedOriginY = 'top';

  if (edge === 'mr') {
    nextWidth = clamp(width + dxSrc, minW, natural.width - cropX);
    fixedOriginX = img.flipX ? 'right' : 'left';
  } else if (edge === 'ml') {
    const shift = clamp(dxSrc, -cropX, width - minW);
    nextCropX = cropX + shift;
    nextWidth = width - shift;
    fixedOriginX = img.flipX ? 'left' : 'right';
  } else if (edge === 'mb') {
    nextHeight = clamp(height + dySrc, minH, natural.height - cropY);
    fixedOriginY = img.flipY ? 'bottom' : 'top';
  } else if (edge === 'mt') {
    const shift = clamp(dySrc, -cropY, height - minH);
    nextCropY = cropY + shift;
    nextHeight = height - shift;
    fixedOriginY = img.flipY ? 'top' : 'bottom';
  }

  return {
    cropX: nextCropX,
    cropY: nextCropY,
    width: nextWidth,
    height: nextHeight,
    fixedOriginX,
    fixedOriginY,
  };
}

/**
 * Apply edge crop state while keeping the opposite edge anchored in world coordinates
 * @param {fabric.Image} img - Target image
 * @param {Object} nextState - Result from computeEdgeCropState
 */
export function applyEdgeCropState(img, nextState) {
  if (!img || !nextState) {
    return;
  }

  const fixedPoint = img.getPointByOrigin
    ? img.getPointByOrigin(nextState.fixedOriginX, nextState.fixedOriginY)
    : null;

  img.set({
    cropX: nextState.cropX,
    cropY: nextState.cropY,
    width: nextState.width,
    height: nextState.height,
  });

  if (fixedPoint && img.setPositionByOrigin) {
    img.setPositionByOrigin(fixedPoint, nextState.fixedOriginX, nextState.fixedOriginY);
  }
  if (img.setCoords) {
    img.setCoords();
  }
}

/**
 * Transform canvas pointer delta into target image's local unrotated axes
 * @param {number} dx - World delta X
 * @param {number} dy - World delta Y
 * @param {number} angleDeg - Object angle in degrees
 * @returns {{x: number, y: number}}
 */
function rotateDeltaToLocal(dx, dy, angleDeg) {
  const rad = (-angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return {
    x: dx * cos - dy * sin,
    y: dx * sin + dy * cos,
  };
}

/**
 * Install non-destructive edge-crop action handlers on ml/mr/mt/mb controls of a fabric.Image
 * @param {fabric.Image} img - Fabric image object
 */
export function installImageEdgeCropControls(img) {
  if (!img || img.type !== 'image' || img.__edgeCropControlsInstalled) {
    return;
  }
  if (!fabric.Control) {
    return;
  }

  const baseControls =
    img.controls || (fabric.Object.prototype && fabric.Object.prototype.controls);
  if (!baseControls) {
    return;
  }

  const clonedControls = { ...baseControls };

  EDGE_NAMES.forEach((edge) => {
    const baseControl = baseControls[edge];
    if (!baseControl) {
      return;
    }

    clonedControls[edge] = new fabric.Control({
      x: baseControl.x,
      y: baseControl.y,
      offsetX: baseControl.offsetX,
      offsetY: baseControl.offsetY,
      cursorStyleHandler: baseControl.cursorStyleHandler,
      render: baseControl.render,
      actionName: 'cropEdge',
      actionHandler(eventData, transform, x, y) {
        const { target } = transform;
        if (!target || target.type !== 'image') {
          return false;
        }

        if (!transform._edgeCropStart) {
          const baseline = captureImageCropState(target);
          transform._edgeCropStart = {
            ...baseline,
            startX: transform.ex,
            startY: transform.ey,
          };
          target.__edgeCropStartState = baseline;
        }

        const start = transform._edgeCropStart;
        target.set(start);
        if (target.setCoords) {
          target.setCoords();
        }

        const localDelta = rotateDeltaToLocal(x - start.startX, y - start.startY, start.angle || 0);
        const nextState = computeEdgeCropState(target, edge, localDelta.x, localDelta.y);
        applyEdgeCropState(target, nextState);
        target.__edgeCropModified = true;

        return true;
      },
    });
  });

  img.controls = clonedControls;
  img.__edgeCropControlsInstalled = true;
}

/**
 * Interactive non-destructive crop edit session (double-click image to pan/zoom content inside crop frame)
 * @class
 */
export class ImageCropEditSession {
  /**
   * @param {Graphics} graphics - Graphics instance
   * @param {Function} onCommit - Callback (targetImg, finalState, prevState) => Promise|void
   */
  constructor(graphics, onCommit) {
    this._graphics = graphics;
    this._onCommit = onCommit;
    this._target = null;
    this._initialState = null;
    this._ghostImage = null;
    this._cropFrame = null;
    this._active = false;
    this._syncing = false;

    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onObjectMoving = this._handleOverlayTransform.bind(this);
    this._onObjectScaling = this._handleOverlayTransform.bind(this);
  }

  /**
   * Whether a crop edit session is currently active
   * @returns {boolean}
   */
  isActive() {
    return this._active;
  }

  /**
   * Get target image currently being edited
   * @returns {fabric.Image|null}
   */
  getTarget() {
    return this._target;
  }

  /**
   * Enter crop edit mode for a fabric.Image layer
   * @param {fabric.Image} targetImg - Target image layer
   * @returns {boolean}
   */
  // eslint-disable-next-line complexity
  enter(targetImg) {
    if (
      !targetImg ||
      targetImg.type !== 'image' ||
      targetImg.selectable === false ||
      this._active
    ) {
      return false;
    }

    const canvas = this._graphics ? this._graphics.getCanvas() : null;
    if (!canvas) {
      return false;
    }

    this._active = true;
    this._target = targetImg;
    this._initialState = captureImageCropState(targetImg);

    if (this._graphics.suspendObjectsInteraction) {
      this._graphics.suspendObjectsInteraction();
    }

    const natural = getImageNaturalSize(targetImg);
    const targetTopLeft = targetImg.getPointByOrigin
      ? targetImg.getPointByOrigin('left', 'top')
      : { x: targetImg.left || 0, y: targetImg.top || 0 };

    const cropOffsetX = (targetImg.cropX || 0) * (targetImg.scaleX || 1);
    const cropOffsetY = (targetImg.cropY || 0) * (targetImg.scaleY || 1);

    const rawEl = targetImg._element || (targetImg.getElement ? targetImg.getElement() : null);
    const ghostEl = rawEl && typeof rawEl.nodeName === 'string' ? rawEl : null;
    const ghost = new fabric.Image(ghostEl, {
      originX: 'left',
      originY: 'top',
      left: targetTopLeft.x - cropOffsetX,
      top: targetTopLeft.y - cropOffsetY,
      width: natural.width,
      height: natural.height,
      cropX: 0,
      cropY: 0,
      scaleX: targetImg.scaleX || 1,
      scaleY: targetImg.scaleY || 1,
      angle: targetImg.angle || 0,
      flipX: Boolean(targetImg.flipX),
      flipY: Boolean(targetImg.flipY),
      opacity: 0.35,
      selectable: true,
      evented: true,
      lockRotation: true,
      hasBorders: true,
      borderColor: '#90caf9',
      cornerColor: '#90caf9',
    });
    ghost.isCropzone = true;
    if (ghost.setControlsVisibility) {
      ghost.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false, mtr: false });
    }

    const frame = new fabric.Rect({
      originX: 'left',
      originY: 'top',
      left: targetTopLeft.x,
      top: targetTopLeft.y,
      width: (targetImg.width || 1) * (targetImg.scaleX || 1),
      height: (targetImg.height || 1) * (targetImg.scaleY || 1),
      fill: 'transparent',
      stroke: '#38a1ff',
      strokeWidth: 2,
      selectable: true,
      evented: true,
      lockRotation: true,
      hasRotatingPoint: false,
      cornerColor: '#38a1ff',
      borderColor: '#38a1ff',
    });
    frame.isCropzone = true;
    if (frame.setControlsVisibility) {
      frame.setControlsVisibility({ mtr: false });
    }

    this._ghostImage = ghost;
    this._cropFrame = frame;

    canvas.add(ghost, frame);
    canvas.setActiveObject(ghost);
    if (this._graphics && this._graphics.fire) {
      this._graphics.fire('editContextChanged');
    }
    canvas.on({
      'mouse:down': this._onMouseDown,
      'object:moving': this._onObjectMoving,
      'object:scaling': this._onObjectScaling,
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this._onKeyDown);
    }
    canvas.renderAll();

    return true;
  }

  /**
   * Pan underlying image content inside the fixed crop window
   * @param {number} dx - Horizontal shift in canvas pixels
   * @param {number} dy - Vertical shift in canvas pixels
   */
  panContent(dx, dy) {
    if (!this._active || !this._ghostImage) {
      return;
    }
    this._ghostImage.set({
      left: (this._ghostImage.left || 0) + dx,
      top: (this._ghostImage.top || 0) + dy,
    });
    this._ghostImage.setCoords();
    this._syncTargetFromOverlays();
  }

  /**
   * Resize the visible crop window frame
   * @param {{left?: number, top?: number, width?: number, height?: number}} rect - Frame rect
   */
  resizeCropWindow(rect) {
    if (!this._active || !this._cropFrame || !rect) {
      return;
    }
    this._cropFrame.set({
      left: typeof rect.left === 'number' ? rect.left : this._cropFrame.left,
      top: typeof rect.top === 'number' ? rect.top : this._cropFrame.top,
      width:
        typeof rect.width === 'number'
          ? Math.max(MIN_CROP_SIZE, rect.width)
          : this._cropFrame.width,
      height:
        typeof rect.height === 'number'
          ? Math.max(MIN_CROP_SIZE, rect.height)
          : this._cropFrame.height,
      scaleX: 1,
      scaleY: 1,
    });
    this._cropFrame.setCoords();
    this._syncTargetFromOverlays();
  }

  /**
   * Synchronize target image cropX/cropY/width/height/scale/position from ghost & cropFrame
   * @private
   */
  // eslint-disable-next-line complexity
  _syncTargetFromOverlays() {
    if (this._syncing || !this._target || !this._ghostImage || !this._cropFrame) {
      return;
    }
    this._syncing = true;

    const natural = getImageNaturalSize(this._target);
    const ghost = this._ghostImage;
    const frame = this._cropFrame;

    // Normalize frame scale into width/height
    const frameW = Math.max(MIN_CROP_SIZE, (frame.width || 1) * (frame.scaleX || 1));
    const frameH = Math.max(MIN_CROP_SIZE, (frame.height || 1) * (frame.scaleY || 1));
    frame.set({ width: frameW, height: frameH, scaleX: 1, scaleY: 1 });

    const scaleX = Math.max(0.01, ghost.scaleX || 1);
    const scaleY = Math.max(0.01, ghost.scaleY || 1);
    const ghostLeft = ghost.left || 0;
    const ghostTop = ghost.top || 0;
    const ghostW = natural.width * scaleX;
    const ghostH = natural.height * scaleY;

    // Clamp frame inside ghost image bounds
    const clampedFrameW = Math.min(frameW, ghostW);
    const clampedFrameH = Math.min(frameH, ghostH);
    const frameLeft = clamp(frame.left || 0, ghostLeft, ghostLeft + ghostW - clampedFrameW);
    const frameTop = clamp(frame.top || 0, ghostTop, ghostTop + ghostH - clampedFrameH);

    frame.set({
      left: frameLeft,
      top: frameTop,
      width: clampedFrameW,
      height: clampedFrameH,
    });
    frame.setCoords();

    const cropX = clamp((frameLeft - ghostLeft) / scaleX, 0, Math.max(0, natural.width - 1));
    const cropY = clamp((frameTop - ghostTop) / scaleY, 0, Math.max(0, natural.height - 1));
    const cropW = clamp(clampedFrameW / scaleX, 1, natural.width - cropX);
    const cropH = clamp(clampedFrameH / scaleY, 1, natural.height - cropY);

    this._target.set({
      cropX,
      cropY,
      width: cropW,
      height: cropH,
      scaleX,
      scaleY,
    });
    if (this._target.setPositionByOrigin) {
      this._target.setPositionByOrigin(new fabric.Point(frameLeft, frameTop), 'left', 'top');
    } else {
      this._target.set({ left: frameLeft, top: frameTop });
    }
    this._target.setCoords();

    const canvas = this._graphics ? this._graphics.getCanvas() : null;
    if (canvas) {
      canvas.renderAll();
    }
    this._syncing = false;
  }

  /**
   * Handle overlay moving/scaling events
   * @param {{target: fabric.Object}} fEvent - Fabric event
   * @private
   */
  _handleOverlayTransform(fEvent) {
    if (!this._active || !fEvent) {
      return;
    }
    if (fEvent.target === this._ghostImage || fEvent.target === this._cropFrame) {
      this._syncTargetFromOverlays();
    }
  }

  /**
   * Commit on clicking outside overlay controls
   * @param {{target: fabric.Object}} fEvent - Fabric event
   * @private
   */
  _handleMouseDown(fEvent) {
    if (!this._active) {
      return;
    }
    const clicked = fEvent ? fEvent.target : null;
    if (clicked !== this._ghostImage && clicked !== this._cropFrame) {
      this.commit();
    }
  }

  /**
   * Handle Enter (commit) / Escape (cancel)
   * @param {KeyboardEvent} e - Keyboard event
   * @private
   */
  _handleKeyDown(e) {
    if (!this._active) {
      return;
    }
    if (e.keyCode === keyCodes.ENTER || e.key === 'Enter') {
      e.preventDefault();
      this.commit();
    } else if (e.keyCode === keyCodes.ESCAPE || e.key === 'Escape') {
      e.preventDefault();
      this.cancel();
    }
  }

  /**
   * Clean up overlays and canvas listeners
   * @private
   */
  _teardown() {
    const canvas = this._graphics ? this._graphics.getCanvas() : null;
    if (canvas) {
      canvas.off({
        'mouse:down': this._onMouseDown,
        'object:moving': this._onObjectMoving,
        'object:scaling': this._onObjectScaling,
      });
      if (this._ghostImage) {
        canvas.remove(this._ghostImage);
      }
      if (this._cropFrame) {
        canvas.remove(this._cropFrame);
      }
      if (this._graphics.resumeObjectsInteraction) {
        this._graphics.resumeObjectsInteraction();
      }
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this._onKeyDown);
    }

    this._ghostImage = null;
    this._cropFrame = null;
    this._active = false;
    if (this._graphics && this._graphics.fire) {
      this._graphics.fire('editContextChanged');
    }
  }

  /**
   * Commit crop edits through undoable callback
   * @returns {Promise}
   */
  commit() {
    if (!this._active || !this._target) {
      return Promise.resolve();
    }

    const target = this._target;
    const prevState = this._initialState;
    const finalState = captureImageCropState(target);

    this._teardown();
    this._target = null;
    this._initialState = null;

    if (this._onCommit) {
      target.set(prevState);
      if (target.setCoords) {
        target.setCoords();
      }

      return Promise.resolve(this._onCommit(target, finalState, prevState));
    }

    const canvas = this._graphics ? this._graphics.getCanvas() : null;
    if (canvas) {
      canvas.setActiveObject(target);
      canvas.renderAll();
    }

    return Promise.resolve(finalState);
  }

  /**
   * Cancel crop edits and restore original state
   */
  cancel() {
    if (!this._active || !this._target) {
      return;
    }

    const target = this._target;
    const prevState = this._initialState;

    this._teardown();
    target.set(prevState);
    if (target.setCoords) {
      target.setCoords();
    }

    const canvas = this._graphics ? this._graphics.getCanvas() : null;
    if (canvas) {
      canvas.setActiveObject(target);
      canvas.renderAll();
    }

    this._target = null;
    this._initialState = null;
  }

  /**
   * Destroy session completely
   */
  destroy() {
    if (this._active) {
      this.cancel();
    }
    this._graphics = null;
    this._onCommit = null;
  }
}
