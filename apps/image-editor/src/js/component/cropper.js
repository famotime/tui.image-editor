import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import Component from '@/interface/component';
import Cropzone from '@/extension/cropzone';
import { keyCodes, componentNames, CROPZONE_DEFAULT_OPTIONS } from '@/consts';
import { clamp, fixFloatingPoint } from '@/util';

const MOUSE_MOVE_THRESHOLD = 10;
const DEFAULT_OPTION = {
  presetRatio: null,
  top: -10,
  left: -10,
  height: 1,
  width: 1,
};

/**
 * Cropper components
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @class Cropper
 * @ignore
 */
class Cropper extends Component {
  constructor(graphics) {
    super(componentNames.CROPPER, graphics);

    /**
     * Cropzone
     * @type {Cropzone}
     * @private
     */
    this._cropzone = null;

    /**
     * Target image object for cropping when in layer mode
     * @type {fabric.Image}
     * @private
     */
    this._targetObject = null;

    /**
     * Non-interactive dashed guide outline showing target layer crop bounds
     * @type {fabric.Rect|null}
     * @private
     */
    this._targetGuideRect = null;

    /**
     * StartX of Cropzone
     * @type {number}
     * @private
     */
    this._startX = null;

    /**
     * StartY of Cropzone
     * @type {number}
     * @private
     */
    this._startY = null;

    /**
     * State whether shortcut key is pressed or not
     * @type {boolean}
     * @private
     */
    this._withShiftKey = false;

    /**
     * Listeners
     * @type {object.<string, function>}
     * @private
     */
    this._listeners = {
      keydown: this._onKeyDown.bind(this),
      keyup: this._onKeyUp.bind(this),
      mousedown: this._onFabricMouseDown.bind(this),
      mousemove: this._onFabricMouseMove.bind(this),
      mouseup: this._onFabricMouseUp.bind(this),
    };
  }

  /**
   * Suspend canvas interaction while cropper is active
   * @param {fabric.Canvas} canvas - Fabric canvas
   * @private
   */
  _suspendCanvasInteraction(canvas) {
    if (this.graphics && this.graphics.suspendObjectsInteraction) {
      this.graphics.suspendObjectsInteraction();

      return;
    }
    canvas.forEachObject((obj) => {
      // {@link http://fabricjs.com/docs/fabric.Object.html#evented}
      obj.evented = false;
    });
  }

  /**
   * Resolve active crop bounding box (target layer rect or full canvas)
   * @returns {{left: number, top: number, width: number, height: number}|null}
   * @private
   */
  _getTargetBounds() {
    if (this._targetObject && this._targetObject.getBoundingRect) {
      const bound = this._targetObject.getBoundingRect(true, true);

      return {
        left: bound.left,
        top: bound.top,
        width: Math.max(1, bound.width),
        height: Math.max(1, bound.height),
      };
    }

    return null;
  }

  /**
   * Build initial cropzone rectangle options (starts hidden so user can freely drag-select)
   * @returns {Object} cropzone rect options
   * @private
   */
  _createInitialCropzoneRect() {
    const bounds = this._getTargetBounds();

    return {
      left: bounds ? bounds.left - 10 : -10,
      top: bounds ? bounds.top - 10 : -10,
      width: 0.5,
      height: 0.5,
      visible: false,
      bounds,
      strokeWidth: 0, // {@link https://github.com/kangax/fabric.js/issues/2860}
      cornerSize: 10,
      cornerColor: 'black',
      fill: 'transparent',
    };
  }

  /**
   * Create dashed non-interactive outline guiding the crop bounds of a target layer
   * @param {fabric.Canvas} canvas - Fabric canvas
   * @private
   */
  _addTargetGuideOutline(canvas) {
    const bounds = this._getTargetBounds();
    if (!bounds) {
      return;
    }
    const guide = new fabric.Rect({
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
      originX: 'left',
      originY: 'top',
      fill: 'transparent',
      stroke: '#38a1ff',
      strokeWidth: 1.5,
      strokeDashArray: [6, 4],
      selectable: false,
      evented: false,
      excludeFromExport: true,
    });
    guide.isGuideObject = true;
    this._targetGuideRect = guide;
    canvas.add(guide);
  }

  /**
   * Start cropping
   */
  start() {
    if (this._cropzone) {
      return;
    }
    const canvas = this.getCanvas();
    this._targetObject = this.getTargetImageObject();
    this._suspendCanvasInteraction(canvas);

    const cropzoneRect = this._createInitialCropzoneRect();
    this._cropzone = new Cropzone(
      canvas,
      extend(cropzoneRect, CROPZONE_DEFAULT_OPTIONS, this.graphics.cropSelectionStyle, {
        padding: 0,
      })
    );

    canvas.discardActiveObject();
    this._addTargetGuideOutline(canvas);
    canvas.add(this._cropzone);
    canvas.on('mouse:down', this._listeners.mousedown);
    canvas.selection = false;
    canvas.defaultCursor = 'crosshair';

    fabric.util.addListener(document, 'keydown', this._listeners.keydown);
    fabric.util.addListener(document, 'keyup', this._listeners.keyup);
  }

  /**
   * End cropping
   */
  // eslint-disable-next-line complexity
  end() {
    const canvas = this.getCanvas();
    const cropzone = this._cropzone;
    const prevTarget = this._targetObject;

    if (canvas) {
      canvas.off({
        'mouse:down': this._listeners.mousedown,
        'mouse:move': this._listeners.mousemove,
        'mouse:up': this._listeners.mouseup,
      });
      canvas.selection = true;
      canvas.defaultCursor = 'default';

      if (this.graphics && this.graphics.resumeObjectsInteraction) {
        this.graphics.resumeObjectsInteraction();
      } else {
        canvas.forEachObject((obj) => {
          obj.evented = true;
        });
      }

      if (this._targetGuideRect) {
        canvas.remove(this._targetGuideRect);
      }

      if (cropzone) {
        if (cropzone.destroy) {
          cropzone.destroy();
        }
        canvas.remove(cropzone);
      }
    }

    this._cropzone = null;
    this._targetGuideRect = null;
    this._targetObject = null;
    this._startX = null;
    this._startY = null;
    this._withShiftKey = false;

    if (canvas && prevTarget && canvas.contains && canvas.contains(prevTarget)) {
      canvas.setActiveObject(prevTarget);
      canvas.renderAll();
    }

    fabric.util.removeListener(document, 'keydown', this._listeners.keydown);
    fabric.util.removeListener(document, 'keyup', this._listeners.keyup);
  }

  /**
   * Get current cropping target image object
   * @returns {fabric.Image|null}
   */
  getTargetObject() {
    return this._targetObject;
  }

  /**
   * Set cropping target image object
   * @param {fabric.Image|null} target
   */
  setTargetObject(target) {
    this._targetObject = target;
  }

  /**
   * Change cropzone visible
   * @param {boolean} visible - cropzone visible state
   */
  changeVisibility(visible) {
    if (this._cropzone) {
      this._cropzone.set({ visible });
    }
  }

  /**
   * onMousedown handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onFabricMouseDown(fEvent) {
    const canvas = this.getCanvas();

    if (fEvent.target) {
      return;
    }

    canvas.selection = false;
    const coord = canvas.getPointer(fEvent.e);

    this._startX = coord.x;
    this._startY = coord.y;

    canvas.on({
      'mouse:move': this._listeners.mousemove,
      'mouse:up': this._listeners.mouseup,
    });
  }

  /**
   * onMousemove handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onFabricMouseMove(fEvent) {
    const cropzone = this._cropzone;
    if (!cropzone) {
      return;
    }
    const canvas = this.getCanvas();
    const pointer = canvas.getPointer(fEvent.e);
    const { x, y } = pointer;

    if (Math.abs(x - this._startX) + Math.abs(y - this._startY) > MOUSE_MOVE_THRESHOLD) {
      canvas.remove(cropzone);
      cropzone.set(
        extend({ visible: true }, this._calcRectDimensionFromPoint(x, y, cropzone.presetRatio))
      );

      canvas.add(cropzone);
      canvas.setActiveObject(cropzone);
    }
  }

  /**
   * Get rect dimension setting from Canvas-Mouse-Position(x, y)
   * @param {number} x - Canvas-Mouse-Position x
   * @param {number} y - Canvas-Mouse-Position Y
   * @param {number|null} presetRatio - fixed aspect ratio (width/height) of the cropzone (null if not set)
   * @returns {{left: number, top: number, width: number, height: number}}
   * @private
   */
  // eslint-disable-next-line complexity
  _calcRectDimensionFromPoint(x, y, presetRatio = null) {
    const canvas = this.getCanvas();
    let minX = 0;
    let minY = 0;
    let maxX = canvas.getWidth();
    let maxY = canvas.getHeight();
    if (this._targetObject && this._targetObject.getBoundingRect) {
      const bound = this._targetObject.getBoundingRect();
      minX = bound.left;
      minY = bound.top;
      maxX = bound.left + bound.width;
      maxY = bound.top + bound.height;
    }
    const startX = clamp(this._startX, minX, maxX);
    const startY = clamp(this._startY, minY, maxY);
    let left = clamp(x, minX, startX);
    let top = clamp(y, minY, startY);
    let width = clamp(x, startX, maxX) - left; // (startX <= x(mouse) <= maxX) - left
    let height = clamp(y, startY, maxY) - top; // (startY <= y(mouse) <= maxY) - top

    if (this._withShiftKey && !presetRatio) {
      // make fixed ratio cropzone
      if (width > height) {
        height = width;
      } else if (height > width) {
        width = height;
      }

      if (startX >= x) {
        left = startX - width;
      }

      if (startY >= y) {
        top = startY - height;
      }
    } else if (presetRatio) {
      // Restrict cropzone to given presetRatio
      height = width / presetRatio;

      // If moving in a direction where the top left corner moves (ie. top-left, bottom-left, top-right)
      // the left and/or top values has to be changed based on the new height/width
      if (startX >= x) {
        left = clamp(startX - width, minX, maxX);
      }

      if (startY >= y) {
        top = clamp(startY - height, minY, maxY);
      }

      // Check if the new height is too large
      if (top + height > maxY) {
        height = maxY - top; // Set height to max available height
        width = height * presetRatio; // Restrict cropzone to given presetRatio based on the new height

        // If moving in a direction where the top left corner moves (ie. top-left, bottom-left, top-right)
        // the left and/or top values has to be changed based on the new height/width
        if (startX >= x) {
          left = clamp(startX - width, minX, maxX);
        }

        if (startY >= y) {
          top = clamp(startY - height, minY, maxY);
        }
      }
    }

    return {
      left,
      top,
      width,
      height,
    };
  }

  /**
   * onMouseup handler in fabric canvas
   * @private
   */
  _onFabricMouseUp() {
    const cropzone = this._cropzone;
    const listeners = this._listeners;
    const canvas = this.getCanvas();

    if (canvas) {
      if (cropzone) {
        canvas.setActiveObject(cropzone);
      }
      canvas.off({
        'mouse:move': listeners.mousemove,
        'mouse:up': listeners.mouseup,
      });
    }
  }

  /**
   * Get cropped image data
   * @param {Object} cropRect cropzone rect
   *  @param {Number} cropRect.left left position
   *  @param {Number} cropRect.top top position
   *  @param {Number} cropRect.width width
   *  @param {Number} cropRect.height height
   * @returns {?{imageName: string, url: string, targetId?: number}} cropped Image data
   */
  getCroppedImageData(cropRect) {
    const canvas = this.getCanvas();
    const containsCropzone = canvas.contains(this._cropzone);
    if (!cropRect) {
      return null;
    }

    if (containsCropzone) {
      canvas.remove(this._cropzone);
    }

    let imageData;
    if (this._targetObject) {
      imageData = {
        imageName: this._targetObject.layerName || this.getImageName(),
        url: this._cropObjectToDataURL(this._targetObject, cropRect),
        targetId: this._targetObject.id,
      };
    } else {
      imageData = {
        imageName: this.getImageName(),
        url: canvas.toDataURL(cropRect),
      };
    }

    if (containsCropzone) {
      canvas.add(this._cropzone);
    }

    return imageData;
  }

  /**
   * Render target object onto offscreen canvas for cropping
   * @param {fabric.Image} targetObj - Target object
   * @param {Object} rect - Crop rect
   * @returns {HTMLCanvasElement}
   * @private
   */
  _renderObjectToTempCanvas(targetObj, rect) {
    if (targetObj && targetObj.setCoords && !targetObj.aCoords) {
      targetObj.setCoords();
    }
    const canvasEl = document.createElement('canvas');
    canvasEl.width = Math.max(1, Math.round(rect.width));
    canvasEl.height = Math.max(1, Math.round(rect.height));
    const ctx = canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (!ctx) {
      return canvasEl;
    }

    ctx.save();
    ctx.translate(-rect.left, -rect.top);
    try {
      if (targetObj && targetObj.render) {
        targetObj.render(ctx);
      }
    } catch (e) {
      // Fallback on mocked object in test environment
    }
    ctx.restore();

    return canvasEl;
  }

  /**
   * Read PNG data URL from canvas element if valid
   * @param {HTMLCanvasElement} canvasEl - Offscreen canvas
   * @returns {string|null}
   * @private
   */
  _readCanvasDataUrl(canvasEl) {
    if (!canvasEl.toDataURL) {
      return null;
    }
    try {
      const url = canvasEl.toDataURL('image/png');

      return url && url !== 'data:,' && !url.includes('data:,') ? url : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Crop specific image object to data URL
   * @param {fabric.Image} targetObj
   * @param {Object} rect
   * @returns {string}
   * @private
   */
  _cropObjectToDataURL(targetObj, rect) {
    const canvasEl = this._renderObjectToTempCanvas(targetObj, rect);
    const dataUrl = this._readCanvasDataUrl(canvasEl);
    if (dataUrl) {
      return dataUrl;
    }
    const canvas = this.getCanvas();

    return canvas && canvas.toDataURL ? canvas.toDataURL(rect) : '';
  }

  /**
   * Get cropped rect
   * @returns {Object} rect
   */
  getCropzoneRect() {
    const cropzone = this._cropzone;

    if (!cropzone || !cropzone.isValid()) {
      return null;
    }

    return {
      left: cropzone.left,
      top: cropzone.top,
      width: cropzone.width,
      height: cropzone.height,
    };
  }

  /**
   * Set a cropzone square
   * @param {number} [presetRatio] - preset ratio
   */
  setCropzoneRect(presetRatio) {
    const canvas = this.getCanvas();
    const cropzone = this._cropzone;
    if (!cropzone) {
      return;
    }

    canvas.discardActiveObject();
    canvas.selection = false;
    canvas.remove(cropzone);

    const bounds = this._getTargetBounds();
    const resetOption = extend({}, DEFAULT_OPTION, {
      left: bounds ? bounds.left - 10 : DEFAULT_OPTION.left,
      top: bounds ? bounds.top - 10 : DEFAULT_OPTION.top,
      visible: false,
    });
    cropzone.set(
      presetRatio
        ? extend({ visible: true }, this._getPresetPropertiesForCropSize(presetRatio))
        : resetOption
    );

    canvas.add(cropzone);
    canvas.selection = true;

    if (presetRatio) {
      canvas.setActiveObject(cropzone);
    }
  }

  /**
   * get a cropzone square info
   * @param {number} presetRatio - preset ratio
   * @returns {{presetRatio: number, left: number, top: number, width: number, height: number}}
   * @private
   */
  _getPresetPropertiesForCropSize(presetRatio) {
    let originalWidth, originalHeight;
    let offsetX = 0;
    let offsetY = 0;

    if (this._targetObject) {
      const bound = this._targetObject.getBoundingRect();
      originalWidth = bound.width;
      originalHeight = bound.height;
      offsetX = bound.left;
      offsetY = bound.top;
    } else {
      const canvas = this.getCanvas();
      originalWidth = canvas.getWidth();
      originalHeight = canvas.getHeight();
    }

    const standardSize = originalWidth >= originalHeight ? originalWidth : originalHeight;
    const getScale = (value, orignalValue) => (value > orignalValue ? orignalValue / value : 1);

    let width = standardSize * presetRatio;
    let height = standardSize;

    const scaleWidth = getScale(width, originalWidth);
    [width, height] = [width, height].map((sizeValue) => sizeValue * scaleWidth);

    const scaleHeight = getScale(height, originalHeight);
    [width, height] = [width, height].map((sizeValue) => fixFloatingPoint(sizeValue * scaleHeight));

    return {
      presetRatio,
      top: offsetY + (originalHeight - height) / 2,
      left: offsetX + (originalWidth - width) / 2,
      width,
      height,
    };
  }

  /**
   * Keydown event handler
   * @param {KeyboardEvent} e - Event object
   * @private
   */
  _onKeyDown(e) {
    if (e.keyCode === keyCodes.SHIFT) {
      this._withShiftKey = true;
    }
  }

  /**
   * Keyup event handler
   * @param {KeyboardEvent} e - Event object
   * @private
   */
  _onKeyUp(e) {
    if (e.keyCode === keyCodes.SHIFT) {
      this._withShiftKey = false;
    }
  }
}

export default Cropper;
