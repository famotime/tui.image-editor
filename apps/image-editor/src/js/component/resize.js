import Component from '@/interface/component';
import { componentNames } from '@/consts';
import Resizezone from '@/extension/resizezone';
import { calcLayersBoundingBox, isManageableLayerObject } from '@/helper/artboardClipHelper';

/**
 * Resize components (supports Artboard resizing without stretching layers, plus legacy canvasImage scaling)
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @class Resize
 * @ignore
 */
class Resize extends Component {
  constructor(graphics) {
    super(componentNames.RESIZE, graphics);

    /**
     * Current dimensions
     * @type {Object}
     * @private
     */
    this._dimensions = null;

    /**
     * Original dimensions
     * @type {Object}
     * @private
     */
    this._originalDimensions = null;

    /**
     * Resizezone object
     * @type {Resizezone}
     * @private
     */
    this._resizezone = null;

    /**
     * Target image layer when resizing a selected layer in decoupled artboard mode
     * @type {fabric.Image|null}
     * @private
     */
    this._targetObject = null;

    /**
     * Previous target image properties for cancel/undo restore
     * @type {Object|null}
     * @private
     */
    this._prevTargetProps = null;

    /**
     * Snapshot of manageable layer transforms captured when entering artboard resize mode
     * @type {Array.<{obj: fabric.Object, left: number, top: number, scaleX: number, scaleY: number}>|null}
     * @private
     */
    this._prevLayerTransforms = null;
  }

  /**
   * Capture transform snapshot of all manageable layers on canvas
   * @returns {Array.<{obj: fabric.Object, left: number, top: number, scaleX: number, scaleY: number}>}
   */
  captureLayerTransforms() {
    const canvas = this.getCanvas();
    if (!canvas || !canvas.getObjects) {
      return [];
    }

    return canvas
      .getObjects()
      .filter(isManageableLayerObject)
      .map((obj) => ({
        obj,
        left: obj.left || 0,
        top: obj.top || 0,
        scaleX: obj.scaleX || 1,
        scaleY: obj.scaleY || 1,
      }));
  }

  /**
   * Restore previously captured manageable layer transforms
   * @param {Array.<{obj: fabric.Object, left: number, top: number, scaleX: number, scaleY: number}>} snapshots
   */
  restoreLayerTransforms(snapshots = []) {
    snapshots.forEach(({ obj, left, top, scaleX, scaleY }) => {
      if (!obj || !obj.set) {
        return;
      }
      obj.set({ left, top, scaleX, scaleY });
      if (obj.setCoords) {
        obj.setCoords();
      }
    });
  }

  /**
   * Get layer transform snapshot captured at start of interactive artboard resize
   * @returns {Array|null}
   */
  getPrevLayerTransforms() {
    return this._prevLayerTransforms
      ? this._prevLayerTransforms.map((item) => ({ ...item }))
      : null;
  }

  /**
   * Scale artboard and all manageable layers proportionally from baseline dimensions/transforms
   * @param {number} width - Target artboard width
   * @param {number} height - Target artboard height
   * @private
   */
  _scaleArtboardAndLayers(width, height) {
    const nextWidth = Math.max(1, Math.round(width || 1));
    const nextHeight = Math.max(1, Math.round(height || 1));
    const currentArtboard =
      this.graphics && this.graphics.getArtboard ? this.graphics.getArtboard() : this._dimensions;
    const baseSize = this._prevArtboardSize || currentArtboard;
    const baseWidth = Math.max(1, (baseSize && baseSize.width) || nextWidth);
    const baseHeight = Math.max(1, (baseSize && baseSize.height) || nextHeight);
    const ratioX = nextWidth / baseWidth;
    const ratioY = nextHeight / baseHeight;

    const snapshots = this._prevLayerTransforms || this.captureLayerTransforms();
    snapshots.forEach(({ obj, left, top, scaleX, scaleY }) => {
      if (!obj || !obj.set) {
        return;
      }
      obj.set({
        left: left * ratioX,
        top: top * ratioY,
        scaleX: scaleX * ratioX,
        scaleY: scaleY * ratioY,
      });
      if (obj.setCoords) {
        obj.setCoords();
      }
    });

    if (this.graphics && this.graphics.setArtboardDimension) {
      this.graphics.setArtboardDimension({ width: nextWidth, height: nextHeight });
    }
    this._dimensions = { width: nextWidth, height: nextHeight };
  }

  /**
   * Get current resize target image layer (null when resizing artboard or legacy canvasImage)
   * @returns {fabric.Image|null}
   */
  getTargetObject() {
    return this._targetObject;
  }

  /**
   * Get previous target object properties captured when entering resize mode
   * @returns {Object|null}
   */
  getPrevTargetProps() {
    return this._prevTargetProps ? { ...this._prevTargetProps } : null;
  }

  /**
   * Determine whether legacy canvasImage scaling mode should be used
   * @returns {boolean}
   * @private
   */
  _isLegacyCanvasImageMode() {
    return Boolean(this.graphics && this.graphics.canvasImage);
  }

  /**
   * Get current dimensions
   * @returns {object}
   */
  getCurrentDimensions() {
    if (this._targetObject) {
      const { width = 1, height = 1, scaleX = 1, scaleY = 1 } = this._targetObject;
      this._dimensions = {
        width: Math.max(1, Math.round(width * scaleX)),
        height: Math.max(1, Math.round(height * scaleY)),
      };

      return this._dimensions;
    }

    if (this._isLegacyCanvasImageMode()) {
      const { canvasImage } = this.graphics;
      const { width, height, scaleX = 1, scaleY = 1 } = canvasImage;
      this._dimensions = {
        width: Math.round(width * scaleX),
        height: Math.round(height * scaleY),
      };

      return this._dimensions;
    }

    if (this.graphics && this.graphics.getArtboard) {
      const artboard = this.graphics.getArtboard();
      if (artboard && artboard.width > 0 && artboard.height > 0) {
        this._dimensions = {
          width: artboard.width,
          height: artboard.height,
        };

        return this._dimensions;
      }
    }

    const canvasImage = this.getCanvasImage();
    if (canvasImage) {
      const { width, height, scaleX = 1, scaleY = 1 } = canvasImage;
      this._dimensions = {
        width: Math.round(width * scaleX),
        height: Math.round(height * scaleY),
      };
    }

    return this._dimensions;
  }

  /**
   * Get original dimensions
   * @returns {object}
   */
  getOriginalDimensions() {
    return this._originalDimensions;
  }

  /**
   * Set original dimensions
   * @param {object} dimensions - Dimensions
   */
  setOriginalDimensions(dimensions) {
    this._originalDimensions = dimensions;
  }

  /**
   * Resize selected layer, Artboard, or legacy canvasImage
   * @param {Object} dimensions - Resize dimensions
   * @param {boolean} [adjustCanvas=true] - Whether to adjust canvas dimensions
   * @param {fabric.Image} [targetObj=null] - Explicit target image layer (for command redo)
   * @returns {Promise}
   */
  resize(dimensions, adjustCanvas = true, targetObj = null) {
    if (!dimensions) {
      return Promise.resolve();
    }

    const activeTarget = targetObj || this._targetObject;
    if (activeTarget) {
      this._appliedResize = true;
      const targetWidth = Math.max(1, Math.round(dimensions.width || 1));
      const targetHeight = Math.max(1, Math.round(dimensions.height || 1));
      const nextScaleX = targetWidth / (activeTarget.width || 1);
      const nextScaleY = targetHeight / (activeTarget.height || 1);

      this._setTargetSizeKeepingTopLeft(activeTarget, nextScaleX, nextScaleY);
      this._dimensions = { width: targetWidth, height: targetHeight };

      const canvas = this.getCanvas();
      if (canvas) {
        canvas.renderAll();
      }

      return Promise.resolve();
    }

    if (!this._isLegacyCanvasImageMode()) {
      this._appliedResize = true;
      this._scaleArtboardAndLayers(dimensions.width, dimensions.height);

      if (adjustCanvas) {
        this.adjustCanvasDimensionBase();
      } else {
        const canvas = this.getCanvas();
        if (canvas) {
          canvas.renderAll();
        }
      }

      return Promise.resolve();
    }

    const { canvasImage } = this.graphics;
    if (!canvasImage) {
      return Promise.resolve();
    }
    this._appliedResize = true;

    const { width, height, scaleX, scaleY } = canvasImage;
    const { width: dimensionsWidth, height: dimensionsHeight } = dimensions;

    const scaleValues = {
      scaleX: dimensionsWidth ? dimensionsWidth / width : scaleX,
      scaleY: dimensionsHeight ? dimensionsHeight / height : scaleY,
    };

    if (scaleX !== scaleValues.scaleX || scaleY !== scaleValues.scaleY) {
      canvasImage.set(scaleValues).setCoords();

      this._dimensions = {
        width: Math.round(canvasImage.width * canvasImage.scaleX),
        height: Math.round(canvasImage.height * canvasImage.scaleY),
      };
    }

    if (adjustCanvas) {
      this.adjustCanvasDimensionBase();
    } else {
      const canvas = this.getCanvas();
      if (canvas) {
        canvas.renderAll();
      }
    }

    return Promise.resolve();
  }

  /**
   * Compute union bounding box of all visible layers on canvas
   * @returns {{left: number, top: number, width: number, height: number}|null}
   */
  getLayersBoundingBox() {
    return calcLayersBoundingBox(this.getCanvas(), true);
  }

  /**
   * Scale a target image layer while keeping its bounding box top-left anchored
   * @param {fabric.Image} target - Target image object
   * @param {number} scaleX - Next scaleX
   * @param {number} scaleY - Next scaleY
   * @private
   */
  _setTargetSizeKeepingTopLeft(target, scaleX, scaleY) {
    const prevBound = target.getBoundingRect ? target.getBoundingRect(true, true) : null;
    target.set({ scaleX, scaleY }).setCoords();
    if (prevBound && target.originX === 'center' && target.originY === 'center') {
      const nextBound = target.getBoundingRect ? target.getBoundingRect(true, true) : null;
      if (nextBound) {
        target
          .set({
            left: (target.left || 0) + (prevBound.left - nextBound.left),
            top: (target.top || 0) + (prevBound.top - nextBound.top),
          })
          .setCoords();
      }
    }
  }

  /**
   * Start resizing
   */
  // eslint-disable-next-line complexity
  start() {
    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }

    const target = !this._isLegacyCanvasImageMode() ? this.getTargetImageObject() : null;
    this._targetObject = target;

    // 仅在画板/旧版底图模式下重置缩放，避免打断图层编辑时的视口上下文
    if (!target) {
      if (this.graphics && this.graphics.resetZoom) {
        this.graphics.resetZoom();
      }
      if (canvas.setViewportTransform) {
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      }
    }

    const dimensions = this.getCurrentDimensions();
    if (dimensions) {
      this.setOriginalDimensions(dimensions);
    }

    if (!dimensions) {
      this._targetObject = null;

      return;
    }

    const lowerEl = canvas.lowerCanvasEl;
    const initialCssWidth =
      lowerEl && lowerEl.getBoundingClientRect
        ? lowerEl.getBoundingClientRect().width
        : dimensions.width;
    this._displayScale =
      dimensions.width && initialCssWidth ? initialCssWidth / dimensions.width : 1;

    if (!this._resizezone) {
      this._appliedResize = false;
      if (this.graphics && this.graphics.suspendObjectsInteraction) {
        this.graphics.suspendObjectsInteraction();
      } else {
        canvas.forEachObject((obj) => {
          obj.evented = false;
        });
      }

      let zoneLeft = 0;
      let zoneTop = 0;

      if (target) {
        this._prevTargetProps = {
          originX: target.originX,
          originY: target.originY,
          left: target.left,
          top: target.top,
          scaleX: target.scaleX,
          scaleY: target.scaleY,
        };
        const bound = target.getBoundingRect ? target.getBoundingRect(true, true) : null;
        zoneLeft = bound ? bound.left : target.left || 0;
        zoneTop = bound ? bound.top : target.top || 0;
      } else if (this._isLegacyCanvasImageMode()) {
        const { canvasImage } = this.graphics;
        this._prevImageProps = {
          originX: canvasImage.originX,
          originY: canvasImage.originY,
          left: canvasImage.left,
          top: canvasImage.top,
          scaleX: canvasImage.scaleX,
          scaleY: canvasImage.scaleY,
        };
        canvasImage
          .set({
            originX: 'left',
            originY: 'top',
            left: 0,
            top: 0,
          })
          .setCoords();
      } else {
        this._prevArtboardSize = { ...dimensions };
        this._prevLayerTransforms = this.captureLayerTransforms();
      }

      this._resizezone = new Resizezone(canvas, {
        width: dimensions.width,
        height: dimensions.height,
        left: zoneLeft,
        top: zoneTop,
        onResizing: (dim) => this._onZoneResizing(dim),
        onModified: (dim) => this._onZoneModified(dim),
      });

      canvas.discardActiveObject();
      canvas.add(this._resizezone);
      canvas.setActiveObject(this._resizezone);
      canvas.selection = false;
      canvas.renderAll();
    }
  }

  /**
   * Restore state when resize mode ends without applying
   * @private
   */
  _restoreCancelledResize() {
    if (this._targetObject && this._prevTargetProps) {
      this._targetObject.set(this._prevTargetProps).setCoords();

      return;
    }
    if (this._prevImageProps && this.graphics.canvasImage) {
      this.graphics.canvasImage.set(this._prevImageProps).setCoords();
      this.adjustCanvasDimensionBase();

      return;
    }
    if (this._prevArtboardSize && this.graphics.setArtboardDimension) {
      if (this._prevLayerTransforms) {
        this.restoreLayerTransforms(this._prevLayerTransforms);
      }
      this.graphics.setArtboardDimension(this._prevArtboardSize);
      this.adjustCanvasDimensionBase();
    }
  }

  /**
   * End resizing
   */
  // eslint-disable-next-line complexity
  end() {
    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }

    if (this._resizezone) {
      canvas.remove(this._resizezone);
      this._resizezone = null;
      canvas.selection = true;

      if (!this._appliedResize) {
        this._restoreCancelledResize();
      }
      const prevTarget = this._targetObject;
      this._targetObject = null;
      this._prevTargetProps = null;
      this._prevImageProps = null;
      this._prevArtboardSize = null;
      this._prevLayerTransforms = null;
      this._appliedResize = false;

      if (this.graphics && this.graphics.resumeObjectsInteraction) {
        this.graphics.resumeObjectsInteraction();
      } else {
        canvas.forEachObject((obj) => {
          obj.evented = true;
        });
      }
      if (prevTarget && canvas.contains && canvas.contains(prevTarget)) {
        canvas.setActiveObject(prevTarget);
      }
      canvas.renderAll();
    }
    this._originalDimensions = null;
  }

  /**
   * Zone resizing listener
   * @param {{width: number, height: number}} dim - Dimensions
   * @private
   */
  _onZoneResizing({ width, height }) {
    const canvas = this.getCanvas();

    if (this._targetObject) {
      const nextWidth = Math.max(1, Math.round(width));
      const nextHeight = Math.max(1, Math.round(height));
      const nextScaleX = nextWidth / (this._targetObject.width || 1);
      const nextScaleY = nextHeight / (this._targetObject.height || 1);

      this._setTargetSizeKeepingTopLeft(this._targetObject, nextScaleX, nextScaleY);
      this._dimensions = { width: nextWidth, height: nextHeight };
      if (canvas) {
        canvas.renderAll();
      }
      this.graphics.fire('resizing', { width: nextWidth, height: nextHeight });

      return;
    }

    if (this._isLegacyCanvasImageMode()) {
      const { canvasImage } = this.graphics;
      canvasImage
        .set({
          originX: 'left',
          originY: 'top',
          left: 0,
          top: 0,
          scaleX: width / canvasImage.width,
          scaleY: height / canvasImage.height,
        })
        .setCoords();
      this._dimensions = { width, height };
    } else {
      const nextWidth = Math.max(1, Math.round(width));
      const nextHeight = Math.max(1, Math.round(height));
      this._scaleArtboardAndLayers(nextWidth, nextHeight);
    }

    if (canvas) {
      canvas.setDimensions(
        {
          width: Math.max(canvas.width, width),
          height: Math.max(canvas.height, height),
        },
        { backstoreOnly: true }
      );
      canvas.renderAll();
    }

    this.graphics.fire('resizing', { width, height });
  }

  /**
   * Update background image dimensions for target resize width and height
   * @param {number} width - Target width
   * @param {number} height - Target height
   * @private
   */
  _updateBackgroundDimensions(width, height) {
    if (!this._isLegacyCanvasImageMode()) {
      this._scaleArtboardAndLayers(width, height);

      return;
    }

    const { canvasImage } = this.graphics;
    if (!canvasImage) {
      return;
    }
    canvasImage
      .set({
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        scaleX: width / canvasImage.width,
        scaleY: height / canvasImage.height,
      })
      .setCoords();

    this._dimensions = { width, height };
  }

  /**
   * Sync canvas backstore and DOM wrapper display dimensions
   * @param {number} width - Target width
   * @param {number} height - Target height
   * @private
   */
  _syncCanvasDimensions(width, height) {
    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }
    canvas.setDimensions({ width, height }, { backstoreOnly: true });

    const displayScale = this._displayScale || 1;
    const cssWidth = Math.round(width * displayScale);
    const cssHeight = Math.round(height * displayScale);

    this.graphics.setCanvasCssDimension({
      width: `${cssWidth}px`,
      height: `${cssHeight}px`,
      'max-width': `${cssWidth}px`,
      'max-height': `${cssHeight}px`,
    });
    this.syncCanvasDomDimension(cssWidth, cssHeight);

    if (canvas.wrapperEl && canvas.wrapperEl.closest) {
      const editorArea = canvas.wrapperEl.closest('.tui-image-editor');
      if (editorArea) {
        editorArea.style.width = `${cssWidth}px`;
        editorArea.style.height = `${cssHeight}px`;
      }
    }

    canvas.calcOffset();
    canvas.renderAll();
  }

  /**
   * Apply updated dimensions to canvas, image/artboard, resizezone and sync CSS display dimension
   * @param {number} width - Target width
   * @param {number} height - Target height
   * @private
   */
  _applyDimensions(width, height) {
    if (this._targetObject) {
      const nextWidth = Math.max(1, Math.round(width));
      const nextHeight = Math.max(1, Math.round(height));
      const nextScaleX = nextWidth / (this._targetObject.width || 1);
      const nextScaleY = nextHeight / (this._targetObject.height || 1);

      this._setTargetSizeKeepingTopLeft(this._targetObject, nextScaleX, nextScaleY);
      this._dimensions = { width: nextWidth, height: nextHeight };

      if (this._resizezone) {
        const bound = this._targetObject.getBoundingRect
          ? this._targetObject.getBoundingRect(true, true)
          : null;
        this._resizezone.updateDimensions({
          width: nextWidth,
          height: nextHeight,
          left: bound ? bound.left : this._targetObject.left || 0,
          top: bound ? bound.top : this._targetObject.top || 0,
        });
      }

      const canvas = this.getCanvas();
      if (canvas) {
        canvas.renderAll();
      }
      this.graphics.fire('resizing', { width: nextWidth, height: nextHeight });

      return;
    }

    this._updateBackgroundDimensions(width, height);
    this._syncCanvasDimensions(width, height);

    if (this._resizezone) {
      this._resizezone.updateDimensions({ width, height, left: 0, top: 0 });
    }

    this.graphics.fire('resizing', { width, height });
  }

  /**
   * Zone modified listener
   * @param {{width: number, height: number}} dim - Dimensions
   * @private
   */
  _onZoneModified({ width, height }) {
    this._applyDimensions(width, height);
  }

  /**
   * Sync dimensions with external UI inputs
   * @param {{width: number, height: number}} dimensions - Dimensions
   */
  syncDimensions(dimensions) {
    const { width, height } = dimensions;
    this._applyDimensions(width, height);
  }

  /**
   * Set lock aspect ratio
   * @param {boolean} lockState - Lock state
   */
  setLockAspectRatio(lockState) {
    if (this._resizezone) {
      this._resizezone.setLockAspectRatio(lockState);
    }
  }
}

export default Resize;
