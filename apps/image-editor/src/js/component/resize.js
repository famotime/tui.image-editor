import Component from '@/interface/component';
import { componentNames } from '@/consts';
import Resizezone from '@/extension/resizezone';
import { calcLayersBoundingBox } from '@/helper/artboardClipHelper';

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
   * Resize Artboard (or legacy canvasImage when explicitly set)
   * @param {Object} dimensions - Resize dimensions
   * @param {boolean} [adjustCanvas=true] - Whether to adjust canvas dimensions
   * @returns {Promise}
   */
  resize(dimensions, adjustCanvas = true) {
    if (!dimensions) {
      return Promise.resolve();
    }

    if (!this._isLegacyCanvasImageMode()) {
      this._appliedResize = true;
      const width = Math.max(1, Math.round(dimensions.width || 1));
      const height = Math.max(1, Math.round(dimensions.height || 1));

      if (this.graphics && this.graphics.setArtboardDimension) {
        this.graphics.setArtboardDimension({ width, height });
      }
      this._dimensions = { width, height };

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
   * Start resizing
   */
  // eslint-disable-next-line complexity
  start() {
    // 进入调整尺寸模式前重置缩放，保证图像完整显示且控制边框贴合边缘
    if (this.graphics && this.graphics.resetZoom) {
      this.graphics.resetZoom();
    }

    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }

    if (canvas.setViewportTransform) {
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    }

    const dimensions = this.getCurrentDimensions();
    if (dimensions) {
      this.setOriginalDimensions(dimensions);
    }

    if (!dimensions) {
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

      if (this._isLegacyCanvasImageMode()) {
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
      }

      this._resizezone = new Resizezone(canvas, {
        width: dimensions.width,
        height: dimensions.height,
        left: 0,
        top: 0,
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
        if (this._prevImageProps && this.graphics.canvasImage) {
          this.graphics.canvasImage.set(this._prevImageProps).setCoords();
          this.adjustCanvasDimensionBase();
        } else if (this._prevArtboardSize && this.graphics.setArtboardDimension) {
          this.graphics.setArtboardDimension(this._prevArtboardSize);
          this.adjustCanvasDimensionBase();
        }
      }
      this._prevImageProps = null;
      this._prevArtboardSize = null;
      this._appliedResize = false;

      if (this.graphics && this.graphics.resumeObjectsInteraction) {
        this.graphics.resumeObjectsInteraction();
      } else {
        canvas.forEachObject((obj) => {
          obj.evented = true;
        });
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
      if (this.graphics && this.graphics.setArtboardDimension) {
        this.graphics.setArtboardDimension({ width: nextWidth, height: nextHeight });
      }
      this._dimensions = { width: nextWidth, height: nextHeight };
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
      if (this.graphics && this.graphics.setArtboardDimension) {
        this.graphics.setArtboardDimension({ width, height });
      }
      this._dimensions = { width, height };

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
