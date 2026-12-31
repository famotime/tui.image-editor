import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import isArray from 'tui-code-snippet/type/isArray';
import isString from 'tui-code-snippet/type/isString';
import forEachArray from 'tui-code-snippet/collection/forEachArray';
import forEachOwnProperties from 'tui-code-snippet/collection/forEachOwnProperties';
import CustomEvents from 'tui-code-snippet/customEvents/customEvents';
import {
  makeSelectionUndoData,
  makeSelectionUndoDatum,
  setCachedUndoDataForDimension,
} from '@/helper/selectionModifyHelper';
import {
  getScaledSelectionStyle,
  installRefinedSelectionRenderer,
  syncCanvasSelectionScale,
} from '@/helper/selectionStyleHelper';
import { createComponentInstances, createDrawingModeInstances } from '@/graphicsRegistry';
import EditorStateMachine from '@/editorStateMachine';
import {
  createDragState,
  flushClonedObjects,
  handleDragInteraction,
  relinkRelatedObjects,
  syncRelatedObject,
} from '@/helper/dragCloneHelper';
import {
  applyArtboardBackground,
  GhostOverflowOverlay,
  isManageableLayerObject,
} from '@/helper/artboardClipHelper';
import {
  captureImageCropState,
  ImageCropEditSession,
  installImageEdgeCropControls,
} from '@/helper/imageCropHelper';
import { SnapGuideController } from '@/helper/snapGuideHelper';
import { getProperties, includes, isShape, stamp } from '@/util';
import {
  componentNames as components,
  eventNames as events,
  drawingModes,
  fObjectOptions,
  rejectMessages,
} from '@/consts';

const DEFAULT_CSS_MAX_WIDTH = 1000;
const DEFAULT_CSS_MAX_HEIGHT = 800;
const EXTRA_PX_FOR_PASTE = 10;

const cssOnly = {
  cssOnly: true,
};
const backstoreOnly = {
  backstoreOnly: true,
};

/**
 * Graphics class
 * @class
 * @param {string|HTMLElement} wrapper - Wrapper's element or selector
 * @param {Object} [option] - Canvas max width & height of css
 *  @param {number} option.cssMaxWidth - Canvas css-max-width
 *  @param {number} option.cssMaxHeight - Canvas css-max-height
 * @ignore
 */
class Graphics {
  constructor(element, { cssMaxWidth, cssMaxHeight } = {}) {
    /**
     * Fabric image instance
     * @type {fabric.Image}
     */
    this.canvasImage = null;

    /**
     * Max width of canvas elements
     * @type {number}
     */
    this.cssMaxWidth = cssMaxWidth || DEFAULT_CSS_MAX_WIDTH;

    /**
     * Max height of canvas elements
     * @type {number}
     */
    this.cssMaxHeight = cssMaxHeight || DEFAULT_CSS_MAX_HEIGHT;

    /**
     * cropper Selection Style
     * @type {Object}
     */
    this.cropSelectionStyle = {};

    /**
     * target fabric object for copy paste feature
     * @type {fabric.Object}
     * @private
     */
    this.targetObjectForCopyPaste = null;

    /**
     * Image name
     * @type {string}
     */
    this.imageName = '';

    /**
     * Object Map
     * @type {Object}
     * @private
     */
    this._objects = {};

    /**
     * Fabric-Canvas instance
     * @type {fabric.Canvas}
     * @private
     */
    this._canvas = null;

    /**
     * Editor state machine
     * @type {EditorStateMachine}
     * @private
     */
    this._stateMachine = new EditorStateMachine();
    this._stateMachine.on('modeChanged', (mode) => {
      this._drawingMode = mode;
      if (mode === drawingModes.FREE_DRAWING || mode === drawingModes.LINE_DRAWING) {
        this._strokeGroupSeq += 1;
        this._activeStrokeGroupId = `stroke-group-${this._strokeGroupSeq}`;
      } else {
        this._activeStrokeGroupId = null;
      }
    });

    /**
     * Drawing mode
     * @type {string}
     * @private
     */
    this._drawingMode = drawingModes.NORMAL;

    /**
     * DrawingMode map
     * @type {Object.<string, DrawingMode>}
     * @private
     */
    this._drawingModeMap = {};

    /**
     * Component map
     * @type {Object.<string, Component>}
     * @private
     */
    this._componentMap = {};

    /**
     * fabric event handlers
     * @type {Object.<string, function>}
     * @private
     */
    this._handler = {
      onMouseDown: this._onMouseDown.bind(this),
      onMouseUp: this._onMouseUp.bind(this),
      onMouseDblClick: this._onMouseDblClick.bind(this),
      onObjectAdded: this._onObjectAdded.bind(this),
      onObjectRemoved: this._onObjectRemoved.bind(this),
      onObjectMoved: this._onObjectMoved.bind(this),
      onObjectScaled: this._onObjectScaled.bind(this),
      onObjectModified: this._onObjectModified.bind(this),
      onObjectRotated: this._onObjectRotated.bind(this),
      onObjectSelected: this._onObjectSelected.bind(this),
      onPathCreated: this._onPathCreated.bind(this),
      onSelectionCleared: this._onSelectionCleared.bind(this),
      onSelectionCreated: this._onSelectionCreated.bind(this),
    };

    this._dragState = null;
    this._strokeGroupSeq = 0;
    this._activeStrokeGroupId = null;
    this._artboard = {
      width: 0,
      height: 0,
      background: 'transparent',
    };
    this._ghostOverlay = new GhostOverflowOverlay(this);
    this._snapController = new SnapGuideController(this);
    this._imageCropSession = new ImageCropEditSession(this, (target, finalState, prevState) => {
      this.fire('imageCropCommitted', {
        id: this.getObjectId(target),
        finalState,
        prevState,
      });
    });

    this._setObjectCachingToFalse();
    installRefinedSelectionRenderer();
    this._setCanvasElement(element);
    this._createDrawingModeInstances();
    this._createComponents();
    this._attachCanvasEvents();
    this._attachZoomEvents();
  }

  /**
   * Destroy canvas element
   */
  destroy() {
    const { wrapperEl } = this._canvas;

    if (this._snapController) {
      this._snapController.destroy();
    }
    if (this._imageCropSession) {
      this._imageCropSession.destroy();
    }
    if (this._ghostOverlay) {
      this._ghostOverlay.destroy();
    }

    this._canvas.clear();

    if (wrapperEl && wrapperEl.parentNode) {
      wrapperEl.parentNode.removeChild(wrapperEl);
    }

    this._detachZoomEvents();
  }

  /**
   * Attach zoom events
   */
  _attachZoomEvents() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.attachKeyboardZoomEvents();
  }

  /**
   * Detach zoom events
   */
  _detachZoomEvents() {
    const zoom = this.getComponent(components.ZOOM);
    if (zoom && zoom.destroy) {
      zoom.destroy();
    } else if (zoom) {
      zoom.detachKeyboardZoomEvents();
    }
  }

  /**
   * Deactivates all objects on canvas
   * @returns {Graphics} this
   */
  deactivateAll() {
    this._canvas.discardActiveObject();

    return this;
  }

  /**
   * Renders all objects on canvas
   * @returns {Graphics} this
   */
  renderAll() {
    this._canvas.renderAll();

    return this;
  }

  /**
   * Adds objects on canvas
   * @param {Object|Array} objects - objects
   */
  add(objects) {
    let theArgs = [];
    if (isArray(objects)) {
      theArgs = objects;
    } else {
      theArgs.push(objects);
    }

    this._canvas.add(...theArgs);
  }

  /**
   * Removes the object or group
   * @param {Object} target - graphics object or group
   * @returns {boolean} true if contains or false
   */
  contains(target) {
    return this._canvas.contains(target);
  }

  /**
   * Gets all objects or group
   * @returns {Array} all objects, shallow copy
   */
  getObjects() {
    return this._canvas.getObjects().slice();
  }

  /**
   * Get an object by id
   * @param {number} id - object id
   * @returns {fabric.Object} object corresponding id
   */
  getObject(id) {
    return this._objects[id];
  }

  /**
   * Removes the object or group
   * @param {Object} target - graphics object or group
   */
  remove(target) {
    this._canvas.remove(target);
  }

  /**
   * Removes all object or group
   * @param {boolean} includesBackground - remove the background image or not
   * @returns {Array} all objects array which is removed
   */
  removeAll(includesBackground) {
    const canvas = this._canvas;
    const objects = canvas.getObjects().slice();
    canvas.remove(...this._canvas.getObjects());

    if (includesBackground) {
      canvas.clear();
    }

    return objects;
  }

  /**
   * Change visibility of all objects (excluding cropzone)
   * @param {boolean} visible - visibility
   */
  changeVisibilityAll(visible) {
    if (!visible) {
      this.discardSelection();
    }
    const objects = this.getObjects();
    objects.forEach((obj) => {
      if (obj.type !== 'cropzone') {
        obj.visible = visible;
      }
    });
    this.getCanvas().renderAll();
  }

  /**
   * Toggle visibility of all objects (excluding cropzone)
   * @returns {boolean} new visibility state
   */
  toggleVisibilityAll() {
    const objects = this.getObjects();
    const editableObjects = objects.filter((obj) => obj.type !== 'cropzone');

    let currentVisible = true;
    if (editableObjects.length > 0) {
      currentVisible = editableObjects[0].visible;
    }

    this.changeVisibilityAll(!currentVisible);

    return !currentVisible;
  }

  /**
   * Removes an object or group by id
   * @param {number} id - object id
   * @returns {Array} removed objects
   */
  removeObjectById(id) {
    const objects = [];
    const canvas = this._canvas;
    const target = this.getObject(id);
    const hasChildrenOnCanvas =
      target &&
      target.isType('group') &&
      !target.isEmpty() &&
      (target.type === 'activeSelection' ||
        target.getObjects().some((child) => canvas.contains(child)));

    if (hasChildrenOnCanvas) {
      canvas.discardActiveObject(); // restore states for each objects
      target.forEachObject((obj) => {
        objects.push(obj);
        canvas.remove(obj);
      });
    } else if (canvas.contains(target)) {
      objects.push(target);
      canvas.remove(target);
    } else if (id !== null && typeof id !== 'undefined') {
      const groupObjs = canvas.getObjects().filter((obj) => obj && obj.layerGroupId === String(id));
      if (groupObjs.length > 0) {
        canvas.discardActiveObject();
        groupObjs.forEach((obj) => {
          objects.push(obj);
          canvas.remove(obj);
        });
      }
    }

    return objects;
  }

  /**
   * Get an id by object instance
   * @param {fabric.Object} object object
   * @returns {number} object id if it exists or null
   */
  getObjectId(object) {
    if (object && object.__fe_id && this._objects[object.__fe_id] === object) {
      return String(object.__fe_id);
    }

    return Object.keys(this._objects).find((key) => object === this._objects[key]) || null;
  }

  /**
   * Gets an active object or group
   * @returns {Object} active object or group instance
   */
  getActiveObject() {
    return this._canvas._activeObject;
  }

  /**
   * Returns the object ID to delete the object.
   * @returns {number} object id for remove
   */
  getActiveObjectIdForRemove() {
    const activeObject = this.getActiveObject();
    if (!activeObject) {
      return null;
    }

    const { type, left, top } = activeObject;
    const isSelection = type === 'activeSelection';

    if (isSelection) {
      const group = new fabric.Group([...activeObject.getObjects()], {
        left,
        top,
      });

      return this._addFabricObject(group);
    }

    return this.getObjectId(activeObject);
  }

  /**
   * Verify that you are ready to erase the object.
   * @returns {boolean} ready for object remove
   */
  isReadyRemoveObject() {
    const activeObject = this.getActiveObject();

    return activeObject && !activeObject.isEditing;
  }

  /**
   * Gets an active group object
   * @returns {Object} active group object instance
   */
  getActiveObjects() {
    const activeObject = this._canvas._activeObject;

    return activeObject && activeObject.type === 'activeSelection' ? activeObject : null;
  }

  /**
   * Get Active object Selection from object ids
   * @param {Array.<Object>} objects - fabric objects
   * @returns {Object} target - target object group
   */
  getActiveSelectionFromObjects(objects) {
    const canvas = this.getCanvas();

    return new fabric.ActiveSelection(objects, { canvas });
  }

  /**
   * Activates an object or group
   * @param {Object} target - target object or group
   */
  setActiveObject(target) {
    this._canvas.setActiveObject(target);
  }

  /**
   * Set Crop selection style
   * @param {Object} style - Selection styles
   */
  setCropSelectionStyle(style) {
    this.cropSelectionStyle = style;
  }

  /**
   * Get component
   * @param {string} name - Component name
   * @returns {Component}
   */
  getComponent(name) {
    return this._componentMap[name];
  }

  /**
   * Get current drawing mode
   * @returns {string}
   */
  getDrawingMode() {
    return this._stateMachine ? this._stateMachine.mode : this._drawingMode;
  }

  /**
   * Get drawing mode options
   * @returns {Object|null}
   */
  getDrawingModeOptions() {
    return this._stateMachine ? this._stateMachine.options : null;
  }

  /**
   * Get editor state machine
   * @returns {EditorStateMachine}
   */
  getStateMachine() {
    return this._stateMachine;
  }

  /**
   * Check if the mode should be kept on selection cleared
   * @param {string} modeName
   * @returns {boolean}
   */
  shouldKeepModeOnDeselect(modeName) {
    return this._stateMachine ? this._stateMachine.shouldKeepModeOnDeselect(modeName) : false;
  }

  /**
   * Start a drawing mode. If the current mode is not 'NORMAL', 'stopDrawingMode()' will be called first.
   * @param {String} mode Can be one of <I>'CROPPER', 'FREE_DRAWING', 'LINE', 'TEXT', 'SHAPE'</I>
   * @param {Object} [option] parameters of drawing mode, it's available with 'FREE_DRAWING', 'LINE_DRAWING'
   *  @param {Number} [option.width] brush width
   *  @param {String} [option.color] brush color
   * @returns {boolean} true if success or false
   */
  startDrawingMode(mode, option) {
    if (this._isSameDrawingMode(mode)) {
      if (this._stateMachine) {
        this._stateMachine.transition(mode, option);
      }

      return true;
    }

    // If the current mode is not 'NORMAL', 'stopDrawingMode()' will be called first.
    this.stopDrawingMode();

    const drawingModeInstance = this._getDrawingModeInstance(mode);
    if (drawingModeInstance && drawingModeInstance.start) {
      drawingModeInstance.start(this, option);

      this._drawingMode = mode;
      if (this._stateMachine) {
        this._stateMachine.transition(mode, option);
      }
      this.fire('editContextChanged');
    }

    return !!drawingModeInstance;
  }

  /**
   * Stop the current drawing mode and back to the 'NORMAL' mode
   */
  stopDrawingMode() {
    if (this._isSameDrawingMode(drawingModes.NORMAL)) {
      return;
    }

    const currentMode = this.getDrawingMode();
    const drawingModeInstance = this._getDrawingModeInstance(currentMode);
    if (drawingModeInstance && drawingModeInstance.end) {
      drawingModeInstance.end(this);
    }
    this._drawingMode = drawingModes.NORMAL;
    if (this._stateMachine) {
      this._stateMachine.transition(drawingModes.NORMAL);
    }
    this.fire('editContextChanged');
  }

  /**
   * Temporarily suspend the current drawing mode (used during Hand/Pan mode)
   * @returns {boolean} true if a non-normal mode was suspended
   */
  suspendDrawingMode() {
    const currentMode = this.getDrawingMode();
    if (currentMode !== drawingModes.NORMAL && currentMode !== drawingModes.ZOOM) {
      const drawingModeInstance = this._getDrawingModeInstance(currentMode);
      if (drawingModeInstance && drawingModeInstance.end) {
        drawingModeInstance.end(this);
      }
      this._drawingMode = drawingModes.NORMAL;

      return this._stateMachine ? this._stateMachine.suspend() : true;
    }

    return false;
  }

  /**
   * Restore the previously suspended drawing mode
   * @returns {{mode: string, options: Object|null}|null} Restored mode or null
   */
  restoreDrawingMode() {
    if (!this._stateMachine) {
      return null;
    }

    const suspended = this._stateMachine.restore();
    if (suspended) {
      const drawingModeInstance = this._getDrawingModeInstance(suspended.mode);
      if (drawingModeInstance && drawingModeInstance.start) {
        drawingModeInstance.start(this, suspended.options);
        this._drawingMode = suspended.mode;
      }

      return suspended;
    }

    return null;
  }

  /**
   * Suspend interaction on objects while preserving their original locked/evented state
   */
  suspendObjectsInteraction() {
    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }

    canvas.forEachObject((obj) => {
      if (typeof obj._originalEvented === 'undefined') {
        obj._originalEvented = obj.evented;
      }
      obj.evented = false;
    });
  }

  /**
   * Restore interaction on objects to their original locked/evented state
   */
  resumeObjectsInteraction() {
    const canvas = this.getCanvas();
    if (!canvas) {
      return;
    }

    canvas.forEachObject((obj) => {
      if (obj.locked || obj.__isLayerLocked) {
        obj.evented = false;
        obj.selectable = false;
      } else {
        obj.evented = true;
      }
      delete obj._originalEvented;
    });
  }

  /**
   * Change zoom of canvas
   * @param {{x: number, y: number}} center - center of zoom
   * @param {number} zoomLevel - zoom level
   */
  zoom({ x, y }, zoomLevel) {
    const zoom = this.getComponent(components.ZOOM);

    zoom.zoom({ x, y }, zoomLevel);
  }

  /**
   * Get zoom mode
   * @returns {string}
   */
  getZoomMode() {
    const zoom = this.getComponent(components.ZOOM);

    return zoom.mode;
  }

  /**
   * Get zoom level
   * @returns {number}
   */
  getZoomLevel() {
    const zoom = this.getComponent(components.ZOOM);

    return zoom.zoomLevel;
  }

  /**
   * Start zoom-in mode
   */
  startZoomInMode() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.startZoomInMode();
  }

  /**
   * Stop zoom-in mode
   */
  endZoomInMode() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.endZoomInMode();
  }

  /**
   * Zoom in one step
   */
  zoomIn() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.zoomIn();
  }

  /**
   * Zoom out one step
   */
  zoomOut() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.zoomOut();
  }

  /**
   * Start hand mode
   */
  startHandMode() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.startHandMode();
  }

  /**
   * Stop hand mode
   */
  endHandMode() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.endHandMode();
  }

  /**
   * Zoom reset
   */
  resetZoom() {
    const zoom = this.getComponent(components.ZOOM);

    zoom.resetZoom();
  }

  /**
   * To data url from canvas
   * @param {Object} options - options for toDataURL
   *   @param {String} [options.format=png] The format of the output image. Either "jpeg" or "png"
   *   @param {Number} [options.quality=1] Quality level (0..1). Only used for jpeg.
   *   @param {Number} [options.multiplier=1] Multiplier to scale by
   *   @param {Number} [options.left] Cropping left offset. Introduced in fabric v1.2.14
   *   @param {Number} [options.top] Cropping top offset. Introduced in fabric v1.2.14
   *   @param {Number} [options.width] Cropping width. Introduced in fabric v1.2.14
   *   @param {Number} [options.height] Cropping height. Introduced in fabric v1.2.14
   * @returns {string} A DOMString containing the requested data URI.
   */
  // eslint-disable-next-line complexity
  toDataURL(options) {
    const cropper = this.getComponent(components.CROPPER);
    cropper.changeVisibility(false);
    if (this._ghostOverlay) {
      this._ghostOverlay.setSuspended(true);
    }
    if (this._snapController) {
      this._snapController.setSuspended(true);
    }

    const canvas = this._canvas;
    const hiddenHelpers = [];
    let prevVpt = null;

    if (canvas && canvas.getObjects) {
      canvas.getObjects().forEach((obj) => {
        if (
          obj &&
          obj.visible !== false &&
          !isManageableLayerObject(obj) &&
          obj !== this.canvasImage
        ) {
          hiddenHelpers.push({ obj, visible: obj.visible });
          obj.visible = false;
        }
      });
    }
    if (canvas && Array.isArray(canvas.viewportTransform)) {
      const vpt = canvas.viewportTransform;
      const isIdentity =
        vpt[0] === 1 &&
        vpt[1] === 0 &&
        vpt[2] === 0 &&
        vpt[3] === 1 &&
        vpt[4] === 0 &&
        vpt[5] === 0;
      if (!isIdentity && canvas.setViewportTransform) {
        prevVpt = vpt.slice();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      }
    }

    let dataUrl;
    try {
      dataUrl = canvas && canvas.toDataURL(options);
    } finally {
      if (prevVpt && canvas && canvas.setViewportTransform) {
        canvas.setViewportTransform(prevVpt);
      }
      hiddenHelpers.forEach(({ obj, visible }) => {
        obj.visible = visible;
      });
      cropper.changeVisibility(true);
      if (this._ghostOverlay) {
        this._ghostOverlay.setSuspended(false);
      }
      if (this._snapController) {
        this._snapController.setSuspended(false);
      }
    }

    return dataUrl;
  }

  /**
   * Save image(background) of canvas
   * @param {string} name - Name of image
   * @param {?fabric.Image} canvasImage - Fabric image instance
   */
  setCanvasImage(name, canvasImage) {
    if (canvasImage) {
      stamp(canvasImage);
    }
    this.imageName = name;
    this.canvasImage = canvasImage;
  }

  /**
   * Set css max dimension
   * @param {{width: number, height: number}} maxDimension - Max width & Max height
   */
  setCssMaxDimension(maxDimension) {
    this.cssMaxWidth = maxDimension.width || this.cssMaxWidth;
    this.cssMaxHeight = maxDimension.height || this.cssMaxHeight;
  }

  /**
   * Adjust canvas dimension with scaling image
   */
  adjustCanvasDimension() {
    const resize = this.getComponent(components.RESIZE);
    const dimensions = resize ? resize.getCurrentDimensions() : null;

    if (!this.canvasImage) {
      if (this._artboard.width > 0 && this._artboard.height > 0) {
        this.adjustCanvasDimensionBase();
      } else if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
        this.setArtboardDimension(dimensions);
        this.adjustCanvasDimensionBase();
      }

      return;
    }

    if (this.getDrawingMode() === drawingModes.RESIZE) {
      this.adjustCanvasDimensionBase();
    } else if (dimensions && this.canvasImage.width) {
      const { width, height } = this.canvasImage;
      const scaleX = dimensions.width / width;
      const scaleY = dimensions.height / height;
      this.canvasImage.set({ scaleX, scaleY }).setCoords();
      this.adjustCanvasDimensionBase();
    } else {
      this.adjustCanvasDimensionBase(this.canvasImage.scale(1));
    }
  }

  adjustCanvasDimensionBase(canvasImage = null) {
    if (!canvasImage) {
      canvasImage = this.canvasImage;
    }

    if (!canvasImage) {
      if (this._artboard.width <= 0 || this._artboard.height <= 0) {
        return;
      }

      const { width, height } = this._artboard;
      const maxDimension = this._calcMaxDimension(width, height);

      this.setCanvasCssDimension({
        width: '100%',
        height: '100%',
        'max-width': `${maxDimension.width}px`,
        'max-height': `${maxDimension.height}px`,
      });
      this.setCanvasBackstoreDimension({
        width,
        height,
      });

      const resize = this.getComponent(components.RESIZE);
      if (this.getDrawingMode() === drawingModes.RESIZE && resize && resize._resizezone) {
        resize._resizezone.set({ left: 0, top: 0 }).setCoords();
      }
      if (this._ghostOverlay) {
        this._ghostOverlay.refresh();
      }

      return;
    }

    const { width, height } = canvasImage.getBoundingRect();
    const maxDimension = this._calcMaxDimension(width, height);

    this.setCanvasCssDimension({
      width: '100%',
      height: '100%', // Set height '' for IE9
      'max-width': `${maxDimension.width}px`,
      'max-height': `${maxDimension.height}px`,
    });

    this.setCanvasBackstoreDimension({
      width,
      height,
    });
    if (this.getDrawingMode() === drawingModes.RESIZE) {
      // 调整尺寸模式下，图片和控制框均对齐原点，避免居中偏移造成错位
      canvasImage
        .set({
          originX: 'left',
          originY: 'top',
          left: 0,
          top: 0,
        })
        .setCoords();

      const resize = this.getComponent(components.RESIZE);
      if (resize && resize._resizezone) {
        resize._resizezone
          .set({
            left: 0,
            top: 0,
          })
          .setCoords();
      }
    } else {
      this._canvas.centerObject(canvasImage);
    }
  }

  /**
   * Set canvas dimension - css only
   *  {@link http://fabricjs.com/docs/fabric.Canvas.html#setDimensions}
   * @param {Object} dimension - Canvas css dimension
   */
  setCanvasCssDimension(dimension) {
    this._canvas.setDimensions(dimension, cssOnly);
    this.syncSelectionScale();
  }

  /**
   * Set canvas dimension - backstore only
   *  {@link http://fabricjs.com/docs/fabric.Canvas.html#setDimensions}
   * @param {Object} dimension - Canvas backstore dimension
   */
  setCanvasBackstoreDimension(dimension) {
    this._canvas.setDimensions(dimension, backstoreOnly);
    this.syncSelectionScale();
  }

  /**
   * Set image properties
   * {@link http://fabricjs.com/docs/fabric.Image.html#set}
   * @param {Object} setting - Image properties
   * @param {boolean} [withRendering] - If true, The changed image will be reflected in the canvas
   */
  setImageProperties(setting, withRendering) {
    const { canvasImage } = this;

    if (!canvasImage) {
      return;
    }

    canvasImage.set(setting).setCoords();
    if (withRendering) {
      this._canvas.renderAll();
    }
  }

  /**
   * Returns canvas element of fabric.Canvas[[lower-canvas]]
   * @returns {HTMLCanvasElement}
   */
  getCanvasElement() {
    return this._canvas.getElement();
  }

  /**
   * Get fabric.Canvas instance
   * @returns {fabric.Canvas}
   */
  getCanvas() {
    return this._canvas;
  }

  /**
   * Get primary image layer on canvas when canvasImage is decoupled
   * @returns {fabric.Image|null}
   */
  getPrimaryImageObject() {
    if (!this._canvas || !this._canvas.getObjects) {
      return null;
    }
    const images = this._canvas
      .getObjects()
      .filter((obj) => isManageableLayerObject(obj) && obj.type === 'image');

    return images.find((obj) => obj.visible !== false) || images[0] || null;
  }

  /**
   * Get canvasImage (fabric.Image instance)
   * @returns {fabric.Image}
   */
  getCanvasImage() {
    return this.canvasImage || this.getPrimaryImageObject();
  }

  /**
   * Enable or disable smart snapping guides
   * @param {boolean} enabled - Snap enabled
   */
  setSnapEnabled(enabled) {
    if (this._snapController) {
      this._snapController.setEnabled(enabled);
    }
  }

  /**
   * Whether smart snapping guides are enabled
   * @returns {boolean}
   */
  isSnapEnabled() {
    return Boolean(this._snapController && this._snapController.isEnabled());
  }

  /**
   * Enter interactive non-destructive crop edit mode for an image layer
   * @param {fabric.Image|number|string} [targetOrId] - Target image or object id
   * @returns {boolean}
   */
  enterImageCropEdit(targetOrId) {
    if (!this._imageCropSession) {
      return false;
    }
    let target = targetOrId;
    if (typeof targetOrId === 'number' || typeof targetOrId === 'string') {
      target = this.getObject(targetOrId);
    } else if (!target) {
      target = this._canvas ? this._canvas.getActiveObject() : null;
    }
    if (!target || target.type !== 'image' || target.selectable === false) {
      return false;
    }

    return this._imageCropSession.enter(target);
  }

  /**
   * Commit active interactive image crop edit session
   * @returns {Promise}
   */
  commitImageCropEdit() {
    return this._imageCropSession ? this._imageCropSession.commit() : Promise.resolve();
  }

  /**
   * Cancel active interactive image crop edit session
   */
  cancelImageCropEdit() {
    if (this._imageCropSession) {
      this._imageCropSession.cancel();
    }
  }

  /**
   * Whether interactive image crop edit session is active
   * @returns {boolean}
   */
  isInImageCropEdit() {
    return Boolean(this._imageCropSession && this._imageCropSession.isActive());
  }

  /**
   * Get artboard state
   * @returns {{width: number, height: number, background: string}}
   */
  getArtboard() {
    if (this._artboard.width > 0 && this._artboard.height > 0) {
      return { ...this._artboard };
    }
    if (this.canvasImage) {
      const { width = 0, height = 0, scaleX = 1, scaleY = 1 } = this.canvasImage;

      return {
        width: Math.round(width * scaleX),
        height: Math.round(height * scaleY),
        background: this._artboard.background,
      };
    }

    return { ...this._artboard };
  }

  /**
   * Set artboard logical dimensions
   * @param {{width: number, height: number}} dimensions - Target dimensions
   */
  setArtboardDimension({ width, height }) {
    this._artboard.width = Math.max(0, Math.round(width || 0));
    this._artboard.height = Math.max(0, Math.round(height || 0));
    this.fire(events.ARTBOARD_CHANGED, this.getArtboard());
  }

  /**
   * Set artboard background fill ('transparent' or color)
   * @param {string} background - Background fill value
   */
  setArtboardBackground(background) {
    this._artboard.background = background || 'transparent';
    applyArtboardBackground(this._canvas, this._artboard.background);
    this.fire(events.ARTBOARD_CHANGED, this.getArtboard());
  }

  /**
   * Get image name
   * @returns {string}
   */
  getImageName() {
    return this.imageName;
  }

  /**
   * Add image object on canvas
   * @param {string} imgUrl - Image url to make object
   * @returns {Promise}
   */
  addImageObject(imgUrl) {
    const callback = this._callbackAfterLoadingImageObject.bind(this);

    return new Promise((resolve, reject) => {
      fabric.Image.fromURL(
        imgUrl,
        (image) => {
          if (!image) {
            reject(rejectMessages.loadingImageFailed);

            return;
          }
          callback(image);
          resolve(this.createObjectProperties(image));
        },
        {
          crossOrigin: 'Anonymous',
        }
      );
    });
  }

  /**
   * Get center position of canvas
   * @returns {Object} {left, top}
   */
  getCenter() {
    return this._canvas.getCenter();
  }

  /**
   * Get cropped rect
   * @returns {Object} rect
   */
  getCropzoneRect() {
    return this.getComponent(components.CROPPER).getCropzoneRect();
  }

  /**
   * Get cropped rect
   * @param {number} [mode] cropzone rect mode
   */
  setCropzoneRect(mode) {
    this.getComponent(components.CROPPER).setCropzoneRect(mode);
  }

  /**
   * Get cropped image data
   * @param {Object} cropRect cropzone rect
   *  @param {Number} cropRect.left left position
   *  @param {Number} cropRect.top top position
   *  @param {Number} cropRect.width width
   *  @param {Number} cropRect.height height
   * @returns {?{imageName: string, url: string}} cropped Image data
   */
  getCroppedImageData(cropRect) {
    return this.getComponent(components.CROPPER).getCroppedImageData(cropRect);
  }

  /**
   * Get crop target object (for layer mode)
   * @returns {fabric.Image|null}
   */
  getCropTargetObject() {
    return this.getComponent(components.CROPPER).getTargetObject();
  }

  /**
   * Set brush option
   * @param {Object} option brush option
   *  @param {Number} option.width width
   *  @param {String} option.color color like 'FFFFFF', 'rgba(0, 0, 0, 0.5)'
   */
  setBrush(option) {
    const drawingMode = this._drawingMode;
    let compName = components.FREE_DRAWING;

    if (drawingMode === drawingModes.LINE_DRAWING) {
      compName = components.LINE;
    }

    this.getComponent(compName).setBrush(option);
  }

  /**
   * Set states of current drawing shape
   * @param {string} type - Shape type (ex: 'rect', 'circle', 'triangle')
   * @param {Object} [options] - Shape options
   *      @param {(ShapeFillOption | string)} [options.fill] - {@link ShapeFillOption} or
   *        Shape foreground color (ex: '#fff', 'transparent')
   *      @param {string} [options.stoke] - Shape outline color
   *      @param {number} [options.strokeWidth] - Shape outline width
   *      @param {number} [options.width] - Width value (When type option is 'rect', this options can use)
   *      @param {number} [options.height] - Height value (When type option is 'rect', this options can use)
   *      @param {number} [options.rx] - Radius x value (When type option is 'circle', this options can use)
   *      @param {number} [options.ry] - Radius y value (When type option is 'circle', this options can use)
   *      @param {number} [options.isRegular] - Whether resizing shape has 1:1 ratio or not
   */
  setDrawingShape(type, options) {
    this.getComponent(components.SHAPE).setStates(type, options);
  }

  /**
   * Set style of current drawing icon
   * @param {string} type - icon type (ex: 'icon-arrow', 'icon-star')
   * @param {Object} [iconColor] - Icon color
   */
  setIconStyle(type, iconColor) {
    this.getComponent(components.ICON).setStates(type, iconColor);
  }

  /**
   * Register icon paths
   * @param {Object} pathInfos - Path infos
   *  @param {string} pathInfos.key - key
   *  @param {string} pathInfos.value - value
   */
  registerPaths(pathInfos) {
    this.getComponent(components.ICON).registerPaths(pathInfos);
  }

  /**
   * Change cursor style
   * @param {string} cursorType - cursor type
   */
  changeCursor(cursorType) {
    const canvas = this.getCanvas();
    canvas.defaultCursor = cursorType;
    canvas.renderAll();
  }

  /**
   * Whether it has the filter or not
   * @param {string} type - Filter type
   * @returns {boolean} true if it has the filter
   */
  hasFilter(type) {
    return this.getComponent(components.FILTER).hasFilter(type);
  }

  /**
   * Set selection style of fabric object by init option
   * @param {Object} styles - Selection styles
   */
  setSelectionStyle(styles) {
    extend(fObjectOptions.SELECTION_STYLE, styles);
    this.syncSelectionScale();
  }

  /**
   * Get selection style scaled for the current canvas display ratio
   * @param {Object} [baseStyle] - Base selection style
   * @returns {Object}
   */
  getScaledSelectionStyle(baseStyle = fObjectOptions.SELECTION_STYLE) {
    return getScaledSelectionStyle(this._canvas, baseStyle);
  }

  /**
   * Sync canvas hit-test tolerance and selection handle sizes with display ratio
   */
  syncSelectionScale() {
    syncCanvasSelectionScale(this._canvas, fObjectOptions.SELECTION_STYLE);
  }

  /**
   * Set object properties
   * @param {number} id - object id
   * @param {Object} props - props
   *     @param {string} [props.fill] Color
   *     @param {string} [props.fontFamily] Font type for text
   *     @param {number} [props.fontSize] Size
   *     @param {string} [props.fontStyle] Type of inclination (normal / italic)
   *     @param {string} [props.fontWeight] Type of thicker or thinner looking (normal / bold)
   *     @param {string} [props.textAlign] Type of text align (left / center / right)
   *     @param {string} [props.textDecoration] Type of line (underline / line-through / overline)
   * @returns {Object} applied properties
   */
  setObjectProperties(id, props) {
    const object = this.getObject(id);
    const clone = extend({}, props);

    object.set(clone);

    object.setCoords();

    this.getCanvas().renderAll();

    return clone;
  }

  /**
   * Get object properties corresponding key
   * @param {number} id - object id
   * @param {Array<string>|ObjectProps|string} keys - property's key
   * @returns {Object} properties
   */
  getObjectProperties(id, keys) {
    const object = this.getObject(id);
    const props = {};

    if (isString(keys)) {
      props[keys] = object[keys];
    } else if (isArray(keys)) {
      forEachArray(keys, (value) => {
        props[value] = object[value];
      });
    } else {
      forEachOwnProperties(keys, (value, key) => {
        props[key] = object[key];
      });
    }

    return props;
  }

  /**
   * Get object position by originX, originY
   * @param {number} id - object id
   * @param {string} originX - can be 'left', 'center', 'right'
   * @param {string} originY - can be 'top', 'center', 'bottom'
   * @returns {Object} {{x:number, y: number}} position by origin if id is valid, or null
   */
  getObjectPosition(id, originX, originY) {
    const targetObj = this.getObject(id);
    if (!targetObj) {
      return null;
    }

    return targetObj.getPointByOrigin(originX, originY);
  }

  /**
   * Set object position  by originX, originY
   * @param {number} id - object id
   * @param {Object} posInfo - position object
   *  @param {number} posInfo.x - x position
   *  @param {number} posInfo.y - y position
   *  @param {string} posInfo.originX - can be 'left', 'center', 'right'
   *  @param {string} posInfo.originY - can be 'top', 'center', 'bottom'
   * @returns {boolean} true if target id is valid or false
   */
  setObjectPosition(id, posInfo) {
    const targetObj = this.getObject(id);
    const { x, y, originX, originY } = posInfo;
    if (!targetObj) {
      return false;
    }

    const targetOrigin = targetObj.getPointByOrigin(originX, originY);
    const centerOrigin = targetObj.getPointByOrigin('center', 'center');
    const diffX = centerOrigin.x - targetOrigin.x;
    const diffY = centerOrigin.y - targetOrigin.y;

    targetObj.set({
      left: x + diffX,
      top: y + diffY,
    });

    targetObj.setCoords();

    return true;
  }

  /**
   * Get the canvas size
   * @returns {Object} {{width: number, height: number}} image size
   */
  getCanvasSize() {
    if (this._artboard.width > 0 && this._artboard.height > 0) {
      return {
        width: this._artboard.width,
        height: this._artboard.height,
      };
    }
    const image = this.getCanvasImage();

    return {
      width: image ? image.width : 0,
      height: image ? image.height : 0,
    };
  }

  /**
   * Create fabric static canvas
   * @returns {Object} {{width: number, height: number}} image size
   */
  createStaticCanvas() {
    const staticCanvas = new fabric.StaticCanvas();

    staticCanvas.set({
      enableRetinaScaling: false,
    });

    return staticCanvas;
  }

  /**
   * Get a DrawingMode instance
   * @param {string} modeName - DrawingMode Class Name
   * @returns {DrawingMode} DrawingMode instance
   * @private
   */
  _getDrawingModeInstance(modeName) {
    return this._drawingModeMap[modeName];
  }

  /**
   * Set object caching to false. This brought many bugs when draw Shape & cropzone
   * @see http://fabricjs.com/fabric-object-caching
   * @private
   */
  _setObjectCachingToFalse() {
    fabric.Object.prototype.objectCaching = false;
  }

  /**
   * Set canvas element to fabric.Canvas
   * @param {Element|string} element - Wrapper or canvas element or selector
   * @private
   */
  _setCanvasElement(element) {
    let selectedElement;
    let canvasElement;

    if (element.nodeType) {
      selectedElement = element;
    } else {
      selectedElement = document.querySelector(element);
    }

    if (selectedElement.nodeName.toUpperCase() !== 'CANVAS') {
      canvasElement = document.createElement('canvas');
      selectedElement.appendChild(canvasElement);
    } else {
      canvasElement = selectedElement;
    }

    this._canvas = new fabric.Canvas(canvasElement, {
      containerClass: 'tui-image-editor-canvas-container',
      enableRetinaScaling: false,
      preserveObjectStacking: true,
      controlsAboveOverlay: true,
    });
    this.syncSelectionScale();
    if (this._ghostOverlay) {
      this._ghostOverlay.attach(this._canvas);
    }
    if (this._snapController) {
      this._snapController.attach(this._canvas);
    }
    applyArtboardBackground(this._canvas, this._artboard.background);

    // 对 Fabric 的 2D 滤镜后端打补丁，在 getContext 时启用 willReadFrequently:true
    // 避免 getImageData 多次读取时产生浏览器性能警告
    if (fabric.Canvas2dFilterBackend) {
      fabric.Canvas2dFilterBackend.prototype.applyFilters = function (
        filters,
        sourceElement,
        sourceWidth,
        sourceHeight,
        targetCanvas
      ) {
        const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(sourceElement, 0, 0, sourceWidth, sourceHeight);
        const imageData = ctx.getImageData(0, 0, sourceWidth, sourceHeight);
        const originalImageData = ctx.getImageData(0, 0, sourceWidth, sourceHeight);
        const pipelineState = {
          sourceWidth,
          sourceHeight,
          imageData,
          originalEl: sourceElement,
          originalImageData,
          canvasEl: targetCanvas,
          ctx,
          filterBackend: this,
        };
        filters.forEach((filter) => {
          filter.applyTo(pipelineState);
        });
        if (
          pipelineState.imageData.width !== sourceWidth ||
          pipelineState.imageData.height !== sourceHeight
        ) {
          targetCanvas.width = pipelineState.imageData.width;
          targetCanvas.height = pipelineState.imageData.height;
        }
        ctx.putImageData(pipelineState.imageData, 0, 0);

        return pipelineState;
      };
    }
  }

  /**
   * Creates DrawingMode instances
   * @private
   */
  _createDrawingModeInstances() {
    createDrawingModeInstances().forEach((drawingMode) => {
      this._register(this._drawingModeMap, drawingMode);
    });
  }

  /**
   * Create components
   * @private
   */
  _createComponents() {
    createComponentInstances(this).forEach((component) => {
      this._register(this._componentMap, component);
    });
  }

  /**
   * Register component
   * @param {Object} map - map object
   * @param {Object} module - module which has getName method
   * @private
   */
  _register(map, module) {
    map[module.getName()] = module;
  }

  /**
   * Get the current drawing mode is same with given mode
   * @param {string} mode drawing mode
   * @returns {boolean} true if same or false
   */
  _isSameDrawingMode(mode) {
    return this.getDrawingMode() === mode;
  }

  /**
   * Calculate max dimension of canvas
   * The css-max dimension is dynamically decided with maintaining image ratio
   * The css-max dimension is lower than canvas dimension (attribute of canvas, not css)
   * @param {number} width - Canvas width
   * @param {number} height - Canvas height
   * @returns {{width: number, height: number}} - Max width & Max height
   * @private
   */
  // eslint-disable-next-line complexity
  _calcMaxDimension(width, height) {
    let { cssMaxWidth, cssMaxHeight } = this;

    if (this._canvas && this._canvas.wrapperEl && this._canvas.wrapperEl.closest) {
      const editorWrap = this._canvas.wrapperEl.closest('.tui-image-editor-wrap');
      if (editorWrap) {
        cssMaxWidth = editorWrap.clientWidth || cssMaxWidth;
        cssMaxHeight = editorWrap.clientHeight || cssMaxHeight;
      }
    }

    const wScaleFactor = cssMaxWidth / width;
    const hScaleFactor = cssMaxHeight / height;
    const scaleFactor = Math.min(wScaleFactor, hScaleFactor);

    return {
      width: Math.floor(width * scaleFactor),
      height: Math.floor(height * scaleFactor),
    };
  }

  /**
   * Callback function after loading image
   * @param {fabric.Image} obj - Fabric image object
   * @private
   */
  /**
   * Preserve 1:1 original resolution for added image objects (viewport zoom adapts display)
   * @param {fabric.Image} obj - Fabric image object
   * @private
   */
  _fitImageObjectToCanvas(obj) {
    if (obj && (typeof obj.scaleX !== 'number' || typeof obj.scaleY !== 'number')) {
      obj.scale(1);
    }
  }

  /**
   * Callback function after loading image
   * @param {fabric.Image} obj - Fabric image object
   * @private
   */
  _callbackAfterLoadingImageObject(obj) {
    const canvas = this.getCanvas();
    this._fitImageObjectToCanvas(obj, canvas);

    if (!this.canvasImage && (this._artboard.width <= 0 || this._artboard.height <= 0)) {
      const initW = Math.max(
        1,
        Math.round(obj.getScaledWidth ? obj.getScaledWidth() : obj.width || 800)
      );
      const initH = Math.max(
        1,
        Math.round(obj.getScaledHeight ? obj.getScaledHeight() : obj.height || 600)
      );
      this.setArtboardDimension({ width: initW, height: initH });
      this.adjustCanvasDimension();
    }

    let centerPos;
    if (this._artboard.width > 0 && this._artboard.height > 0) {
      centerPos = { x: this._artboard.width / 2, y: this._artboard.height / 2 };
    } else if (this.canvasImage) {
      centerPos = this.canvasImage.getCenterPoint();
    } else {
      centerPos = this.getCenter();
    }

    obj.set(this.getScaledSelectionStyle());
    obj.set({
      left: centerPos.x,
      top: centerPos.y,
      crossOrigin: 'Anonymous',
    });
    obj.layerName = obj.layerName || 'Image';

    canvas.add(obj).setActiveObject(obj);
  }

  /**
   * Attach canvas's events
   */
  _attachCanvasEvents() {
    const canvas = this._canvas;
    const handler = this._handler;
    canvas.on({
      'mouse:down': handler.onMouseDown,
      'mouse:up': handler.onMouseUp,
      'mouse:dblclick': handler.onMouseDblClick,
      'object:added': handler.onObjectAdded,
      'object:removed': handler.onObjectRemoved,
      'object:moving': handler.onObjectMoved,
      'object:scaling': handler.onObjectScaled,
      'object:modified': handler.onObjectModified,
      'object:rotating': handler.onObjectRotated,
      'path:created': handler.onPathCreated,
      'selection:cleared': handler.onSelectionCleared,
      'selection:created': handler.onSelectionCreated,
      'selection:updated': handler.onObjectSelected,
    });
  }

  /**
   * Resolve starting pointer coordinates for mousedown
   * @param {MouseEvent|null} event - Mouse event
   * @param {fabric.Object|null} target - Event target
   * @returns {{x: number, y: number}}
   * @private
   */
  _resolveStartPointer(event, target) {
    if (event && typeof event.clientX === 'number') {
      const originPointer = this._canvas.getPointer(event);
      if (originPointer && !isNaN(originPointer.x)) {
        return originPointer;
      }
    }

    return target ? { x: target.left, y: target.top } : { x: 0, y: 0 };
  }

  /**
   * "mouse:down" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onMouseDown(fEvent) {
    this.syncSelectionScale();
    const { e: event, target } = fEvent;
    const startPointer = this._resolveStartPointer(event, target);

    if (target) {
      const { type } = target;
      const undoData = makeSelectionUndoData(target, (item) =>
        makeSelectionUndoDatum(this.getObjectId(item), item, type === 'activeSelection')
      );
      setCachedUndoDataForDimension(undoData);
      this._dragState = createDragState(target, event, startPointer);
    } else {
      this._dragState = null;
    }

    this.fire(events.MOUSE_DOWN, event, startPointer);
  }

  /**
   * "mouse:up" canvas event handler
   * @private
   */
  _onMouseUp() {
    flushClonedObjects(this, this._dragState);
    this._dragState = null;
  }

  /**
   * "mouse:dblclick" canvas event handler (enters crop edit mode for unlocked image layers)
   * @param {{target: fabric.Object}} fEvent - Fabric event
   * @private
   */
  _onMouseDblClick(fEvent) {
    const target = fEvent ? fEvent.target : null;
    if (
      target &&
      target.type === 'image' &&
      !target.isCropzone &&
      target.selectable !== false &&
      this.getDrawingMode() === drawingModes.NORMAL
    ) {
      this.enterImageCropEdit(target);
    }
  }

  /**
   * "object:added" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectAdded(fEvent) {
    const obj = fEvent.target;
    if (obj.isType('cropzone')) {
      return;
    }

    if (obj.type === 'image') {
      installImageEdgeCropControls(obj);
    }

    this._addFabricObject(obj);
  }

  /**
   * "object:removed" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectRemoved(fEvent) {
    const obj = fEvent.target;

    this._removeFabricObject(stamp(obj));
  }

  /**
   * "object:moving" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectMoved(fEvent) {
    const { target, e: event } = fEvent;

    if (this._dragState && target && !target.isType('cropzone')) {
      handleDragInteraction(this, target, event, this._dragState);
    }

    syncRelatedObject(target, this._dragState);

    this._lazyFire(
      events.OBJECT_MOVED,
      (object) => this.createObjectProperties(object),
      fEvent.target
    );
  }

  /**
   * "object:scaling" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectScaled(fEvent) {
    this._lazyFire(
      events.OBJECT_SCALED,
      (object) => this.createObjectProperties(object),
      fEvent.target
    );
  }

  /**
   * "object:modified" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectModified(fEvent) {
    const { target } = fEvent;

    if (flushClonedObjects(this, this._dragState)) {
      this._dragState = null;

      return;
    }

    this._dragState = null;

    if (target && target.__edgeCropModified && target.__edgeCropStartState) {
      const prevState = target.__edgeCropStartState;
      const finalState = captureImageCropState(target);
      delete target.__edgeCropModified;
      delete target.__edgeCropStartState;
      this.fire('imageCropCommitted', {
        id: this.getObjectId(target),
        finalState,
        prevState,
      });

      return;
    }

    if (target.type === 'activeSelection') {
      const items = target.getObjects();

      items.forEach((item) => item.fire('modifiedInGroup', target));
    }

    this.fire(events.OBJECT_MODIFIED, target, this.getObjectId(target));
  }

  /**
   * "object:rotating" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectRotated(fEvent) {
    this._lazyFire(
      events.OBJECT_ROTATED,
      (object) => this.createObjectProperties(object),
      fEvent.target
    );
  }

  /**
   * Lazy event emitter
   * @param {string} eventName - event name
   * @param {Function} paramsMaker - make param function
   * @param {Object} [target] - Object of the event owner.
   * @private
   */
  _lazyFire(eventName, paramsMaker, target) {
    const existEventDelegation = target && target.canvasEventDelegation;
    const delegationState = existEventDelegation ? target.canvasEventDelegation(eventName) : 'none';

    if (delegationState === 'unregistered') {
      target.canvasEventRegister(eventName, (object) => {
        this.fire(eventName, paramsMaker(object));
      });
    }

    if (delegationState === 'none') {
      this.fire(eventName, paramsMaker(target));
    }
  }

  /**
   * "object:selected" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onObjectSelected(fEvent) {
    const target =
      fEvent.target || (fEvent.selected && fEvent.selected[0]) || this._canvas.getActiveObject();
    if (!target) {
      return;
    }
    const params = this.createObjectProperties(target);

    this.fire(events.OBJECT_ACTIVATED, params);
  }

  /**
   * "path:created" canvas event handler
   * @param {{path: fabric.Path}} obj - Path object
   * @private
   */
  _onPathCreated(obj) {
    if (obj.path._isEraserPath) {
      return;
    }

    const { x: left, y: top } = obj.path.getCenterPoint();
    obj.path.set(
      extend(
        {
          left,
          top,
        },
        this.getScaledSelectionStyle()
      )
    );

    if (!obj.path._isEraserPath && this._activeStrokeGroupId) {
      obj.path.layerGroupId = this._activeStrokeGroupId;
    }

    this._addFabricObject(obj.path);

    const params = this.createObjectProperties(obj.path);

    this.fire(events.ADD_OBJECT, params);
  }

  /**
   * "selction:cleared" canvas event handler
   * @private
   */
  _onSelectionCleared() {
    this.fire(events.SELECTION_CLEARED);
  }

  /**
   * "selction:created" canvas event handler
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onSelectionCreated(fEvent) {
    this.syncSelectionScale();
    const target =
      fEvent.target || (fEvent.selected && fEvent.selected[0]) || this._canvas.getActiveObject();
    if (!target) {
      return;
    }
    const params = this.createObjectProperties(target);

    this.fire(events.OBJECT_ACTIVATED, params);
    this.fire(events.SELECTION_CREATED, target);
  }

  /**
   * Canvas discard selection all
   */
  discardSelection() {
    this._canvas.discardActiveObject();
    this._canvas.renderAll();
  }

  /**
   * Canvas Selectable status change
   * @param {boolean} selectable - expect status
   */
  changeSelectableAll(selectable) {
    this._canvas.forEachObject((obj) => {
      if (obj.locked || obj.__isLayerLocked) {
        obj.selectable = false;
        obj.evented = false;

        return;
      }
      obj.selectable = selectable;
      obj.hoverCursor = selectable ? 'move' : 'crosshair';
    });
  }

  /**
   * Keep unlocked non-mosaic shapes selectable in shape mode while locking other objects
   */
  setShapeModeSelectable() {
    this._canvas.forEachObject((obj) => {
      if (obj.locked || obj.__isLayerLocked) {
        obj.selectable = false;
        obj.evented = false;

        return;
      }
      const isEditableShape = isShape(obj) && !obj._isMosaicShape;
      obj.selectable = isEditableShape;
      obj.hoverCursor = isEditableShape ? 'move' : 'crosshair';
    });
  }

  /**
   * Keep unlocked icons selectable in icon mode while locking other objects
   */
  setIconModeSelectable() {
    this._canvas.forEachObject((obj) => {
      if (obj.locked || obj.__isLayerLocked) {
        obj.selectable = false;
        obj.evented = false;

        return;
      }
      const isEditableIcon = obj.get('type') === 'icon';
      obj.selectable = isEditableIcon;
      obj.hoverCursor = isEditableIcon ? 'move' : 'crosshair';
    });
  }

  /**
   * Return object's properties
   * @param {fabric.Object} obj - fabric object
   * @returns {Object} properties object
   */
  createObjectProperties(obj) {
    const predefinedKeys = [
      'left',
      'top',
      'width',
      'height',
      'fill',
      'stroke',
      'strokeWidth',
      'opacity',
      'angle',
    ];
    const id = stamp(obj);
    obj.id = id;
    const props = {
      id,
      type: obj.type,
    };

    extend(props, getProperties(obj, predefinedKeys));

    if (includes(['i-text', 'text'], obj.type)) {
      extend(props, this._createTextProperties(obj, props));
    } else if (includes(['rect', 'triangle', 'circle'], obj.type)) {
      const shapeComp = this.getComponent(components.SHAPE);
      extend(props, {
        fill: shapeComp.makeFillPropertyForUserEvent(obj),
      });
    }

    return props;
  }

  /**
   * Get text object's properties
   * @param {fabric.Object} obj - fabric text object
   * @param {Object} props - properties
   * @returns {Object} properties object
   */
  _createTextProperties(obj) {
    const predefinedKeys = [
      'text',
      'fontFamily',
      'fontSize',
      'fontStyle',
      'textAlign',
      'textDecoration',
      'fontWeight',
    ];
    const props = {};
    extend(props, getProperties(obj, predefinedKeys));

    return props;
  }

  /**
   * Add object array by id
   * @param {fabric.Object} obj - fabric object
   * @returns {number} object id
   */
  _addFabricObject(obj) {
    const id = stamp(obj);
    obj.id = id;
    this._objects[id] = obj;

    return id;
  }

  /**
   * Remove an object in array yb id
   * @param {number} id - object id
   */
  _removeFabricObject(id) {
    delete this._objects[id];
  }

  /**
   * Check whether targetObjectForCopyPaste exists
   * @returns {boolean}
   */
  hasTargetObjectForCopyPaste() {
    return Boolean(this.targetObjectForCopyPaste);
  }

  /**
   * Reset targetObjectForCopyPaste value from activeObject
   */
  resetTargetObjectForCopyPaste() {
    const activeObject = this.getActiveObject();

    if (activeObject) {
      this.targetObjectForCopyPaste = activeObject;
    }
  }

  /**
   * Paste fabric object
   * @returns {Promise}
   */
  pasteObject() {
    if (!this.targetObjectForCopyPaste) {
      return Promise.resolve([]);
    }

    const targetObject = this.targetObjectForCopyPaste;
    const isGroupSelect = targetObject.type === 'activeSelection';
    const originalTargetObjects = isGroupSelect ? targetObject.getObjects() : [targetObject];
    const targetObjects = [...originalTargetObjects];

    targetObjects.forEach((obj) => {
      if (obj.relatedObj && !targetObjects.includes(obj.relatedObj)) {
        targetObjects.push(obj.relatedObj);
      }
    });

    let newTargetObject = null;

    this.discardSelection();

    return this._cloneObject(targetObjects).then((addedObjects) => {
      this._relinkRelatedObjects(targetObjects, addedObjects);
      newTargetObject = this._resolvePastedTarget(
        originalTargetObjects,
        addedObjects,
        isGroupSelect
      );
      this.targetObjectForCopyPaste = newTargetObject;
      this.setActiveObject(newTargetObject);
    });
  }

  /**
   * Re-link relatedObj pairs in added objects
   * @param {Array.<fabric.Object>} targetObjects - target objects
   * @param {Array.<fabric.Object>} addedObjects - added objects
   * @private
   */
  _relinkRelatedObjects(targetObjects, addedObjects) {
    relinkRelatedObjects(targetObjects, addedObjects);
  }

  /**
   * Resolve active target for pasted objects
   * @param {Array.<fabric.Object>} originalTargetObjects - original targets
   * @param {Array.<fabric.Object>} addedObjects - added objects
   * @param {boolean} isGroupSelect - whether originally group select
   * @returns {fabric.Object} resolved target
   * @private
   */
  _resolvePastedTarget(originalTargetObjects, addedObjects, isGroupSelect) {
    if (addedObjects.length === 1) {
      return addedObjects[0];
    }
    if (!isGroupSelect && originalTargetObjects.length === 1) {
      return addedObjects[0];
    }

    return this.getActiveSelectionFromObjects(addedObjects);
  }

  /**
   * Clone object
   * @param {fabric.Object} targetObjects - fabric object
   * @returns {Promise}
   * @private
   */
  _cloneObject(targetObjects) {
    const addedObjects = targetObjects.map((targetObject) => this._cloneObjectItem(targetObject));

    return Promise.all(addedObjects);
  }

  /**
   * Clone object one item
   * @param {fabric.Object} targetObject - fabric object
   * @returns {Promise}
   * @private
   */
  _cloneObjectItem(targetObject) {
    return this._copyFabricObjectForPaste(targetObject).then((clonedObject) => {
      const objectProperties = this.createObjectProperties(clonedObject);
      this.add(clonedObject);

      this.fire(events.ADD_OBJECT, objectProperties);

      return clonedObject;
    });
  }

  /**
   * Copy fabric object with Changed position for copy and paste
   * @param {fabric.Object} targetObject - fabric object
   * @returns {Promise}
   * @private
   */
  _copyFabricObjectForPaste(targetObject) {
    const addExtraPx = (value, isReverse) =>
      isReverse ? value - EXTRA_PX_FOR_PASTE : value + EXTRA_PX_FOR_PASTE;

    return this._copyFabricObject(targetObject).then((clonedObject) => {
      const { left, top, width, height } = clonedObject;
      const { width: canvasWidth, height: canvasHeight } = this.getCanvasSize();
      const rightEdge = left + width / 2;
      const bottomEdge = top + height / 2;

      clonedObject.set(
        extend(
          {
            left: addExtraPx(left, rightEdge + EXTRA_PX_FOR_PASTE > canvasWidth),
            top: addExtraPx(top, bottomEdge + EXTRA_PX_FOR_PASTE > canvasHeight),
          },
          this.getScaledSelectionStyle()
        )
      );

      return clonedObject;
    });
  }

  /**
   * Copy fabric object
   * @param {fabric.Object} targetObject - fabric object
   * @returns {Promise}
   * @private
   */
  _copyFabricObject(targetObject) {
    return new Promise((resolve) => {
      targetObject.clone((cloned) => {
        const shapeComp = this.getComponent(components.SHAPE);
        if (isShape(cloned)) {
          shapeComp.processForCopiedObject(cloned, targetObject);
        }

        resolve(cloned);
      });
    });
  }

  /**
   * Get current active edit context (crop / resize / interactive cropEdit) for layer panel feedback
   * @returns {{mode: string, scope: string, targetId: string|null}|null}
   */
  getActiveEditContext() {
    if (this.isInImageCropEdit && this.isInImageCropEdit()) {
      const target = this._imageCropSession ? this._imageCropSession.getTarget() : null;

      return {
        mode: 'crop',
        scope: 'layer',
        targetId: target && typeof target.id !== 'undefined' ? String(target.id) : null,
      };
    }

    const drawingMode = this.getDrawingMode ? this.getDrawingMode() : '';
    if (drawingMode === 'CROPPER') {
      const cropper = this.getComponent ? this.getComponent(components.CROPPER) : null;
      if (!cropper || !cropper._cropzone) {
        return null;
      }
      const target = this.getCropTargetObject ? this.getCropTargetObject() : null;

      return {
        mode: 'crop',
        scope: target ? 'layer' : 'artboard',
        targetId: target && typeof target.id !== 'undefined' ? String(target.id) : null,
      };
    }

    if (drawingMode === 'RESIZE') {
      const resize = this.getComponent ? this.getComponent(components.RESIZE) : null;
      if (!resize || !resize._resizezone) {
        return null;
      }
      const target = this.getResizeTargetObject ? this.getResizeTargetObject() : null;

      return {
        mode: 'resize',
        scope: target ? 'layer' : 'artboard',
        targetId: target && typeof target.id !== 'undefined' ? String(target.id) : null,
      };
    }

    return null;
  }

  /**
   * Get current resize target image object (for dual-scope layer resize)
   * @returns {fabric.Image|null}
   */
  getResizeTargetObject() {
    const resize = this.getComponent(components.RESIZE);

    return resize && resize.getTargetObject ? resize.getTargetObject() : null;
  }

  /**
   * Get current dimensions
   * @returns {object}
   */
  getCurrentDimensions() {
    const resize = this.getComponent(components.RESIZE);

    return resize.getCurrentDimensions();
  }

  /**
   * Get original dimensions
   * @returns {object}
   */
  getOriginalDimensions() {
    const resize = this.getComponent(components.RESIZE);

    return resize.getOriginalDimensions();
  }

  /**
   * Set original dimensions
   * @param {object} dimensions - Dimensions
   */
  setOriginalDimensions(dimensions) {
    const resize = this.getComponent(components.RESIZE);
    resize.setOriginalDimensions(dimensions);
  }

  /**
   * Resize Image
   * @param {Object} dimensions - Resize dimensions
   * @returns {Promise}
   */
  resize(dimensions) {
    const resize = this.getComponent(components.RESIZE);

    return resize.resize(dimensions);
  }

  /**
   * Sync resize dimensions with Resizezone
   * @param {Object} dimensions - Dimensions
   */
  syncResizeDimensions(dimensions) {
    const resize = this.getComponent(components.RESIZE);
    if (resize && resize.syncDimensions) {
      resize.syncDimensions(dimensions);
    }
  }

  /**
   * Set lock aspect ratio on Resizezone
   * @param {boolean} lockState - Lock state
   */
  setResizeLockAspectRatio(lockState) {
    const resize = this.getComponent(components.RESIZE);
    if (resize && resize.setLockAspectRatio) {
      resize.setLockAspectRatio(lockState);
    }
  }
}

CustomEvents.mixin(Graphics);

export default Graphics;
