import { fabric } from 'fabric';
import Component from '@/interface/component';
import { clamp } from '@/util';
import { componentNames, eventNames, keyCodes, zoomModes } from '@/consts';

const MOUSE_MOVE_THRESHOLD = 10;
const DEFAULT_SCROLL_OPTION = {
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  stroke: '#000000',
  strokeWidth: 0,
  fill: '#000000',
  opacity: 0.4,
  evented: false,
  selectable: false,
  hoverCursor: 'auto',
  isGuideObject: true,
};
const DEFAULT_VERTICAL_SCROLL_RATIO = {
  SIZE: 0.0045,
  MARGIN: 0.003,
  BORDER_RADIUS: 0.003,
};
const DEFAULT_HORIZONTAL_SCROLL_RATIO = {
  SIZE: 0.0066,
  MARGIN: 0.0044,
  BORDER_RADIUS: 0.003,
};
const DEFAULT_ZOOM_LEVEL = 1.0;
const MIN_ZOOM_LEVEL = 0.1;
const MAX_ZOOM_LEVEL = 5.0;
const ZOOM_PRESETS = [
  0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.85, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0,
];
const WHEEL_ZOOM_FACTOR = 1.1;
const ZOOM_EPSILON = 0.001;
const {
  ZOOM_CHANGED,
  ADD_TEXT,
  TEXT_EDITING,
  OBJECT_MODIFIED,
  KEY_DOWN,
  KEY_UP,
  HAND_STARTED,
  HAND_STOPPED,
} = eventNames;

/**
 * Zoom components
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @class Zoom
 * @ignore
 */
class Zoom extends Component {
  constructor(graphics) {
    super(componentNames.ZOOM, graphics);

    /**
     * zoomArea
     * @type {?fabric.Rect}
     * @private
     */
    this.zoomArea = null;

    /**
     * Start point of zoom area
     * @type {?{x: number, y: number}}
     */
    this._startPoint = null;

    /**
     * Center point of every zoom
     * @type {Array.<{prevZoomLevel: number, zoomLevel: number, x: number, y: number}>}
     */
    this._centerPoints = [];

    /**
     * Zoom level (default: 100%(1.0), max: 400%(4.0))
     * @type {number}
     */
    this.zoomLevel = DEFAULT_ZOOM_LEVEL;

    /**
     * Zoom mode ('normal', 'zoom', 'hand')
     * @type {string}
     */
    this.zoomMode = zoomModes.DEFAULT;

    /**
     * Listeners
     * @type {Object.<string, Function>}
     * @private
     */
    this._listeners = {
      startZoom: this._onMouseDownWithZoomMode.bind(this),
      moveZoom: this._onMouseMoveWithZoomMode.bind(this),
      stopZoom: this._onMouseUpWithZoomMode.bind(this),
      startHand: this._onMouseDownWithHandMode.bind(this),
      moveHand: this._onMouseMoveWithHandMode.bind(this),
      stopHand: this._onMouseUpWithHandMode.bind(this),
      zoomChanged: this._changeScrollState.bind(this),
      mouseWheel: this._onMouseWheel.bind(this),
      startTextEditing: this._startTextEditingHandler.bind(this),
      stopTextEditing: this._stopTextEditingHandler.bind(this),
      keydown: this._startHandModeWithSpaceBar.bind(this),
      keyup: this._endHandModeWithSpaceBar.bind(this),
    };

    const canvas = this.getCanvas();

    /**
     * vertical scroll bar
     * @type {fabric.Rect}
     * @private
     */
    this._verticalScroll = new fabric.Rect(DEFAULT_SCROLL_OPTION);

    /**
     * horizontal scroll bar
     * @type {fabric.Rect}
     * @private
     */
    this._horizontalScroll = new fabric.Rect(DEFAULT_SCROLL_OPTION);

    canvas.on(ZOOM_CHANGED, this._listeners.zoomChanged);
    canvas.on('mouse:wheel', this._listeners.mouseWheel);
    canvas.on('text:editing:exited', this._listeners.stopTextEditing);
    canvas.on('selection:cleared', this._listeners.stopTextEditing);

    this.graphics.on(ADD_TEXT, this._listeners.startTextEditing);
    this.graphics.on(TEXT_EDITING, this._listeners.startTextEditing);
    this.graphics.on(OBJECT_MODIFIED, this._listeners.stopTextEditing);
  }

  /**
   * Clean up zoom listeners and timers
   */
  destroy() {
    this.detachKeyboardZoomEvents();
    if (this.scrollBarTid) {
      clearTimeout(this.scrollBarTid);
      this.scrollBarTid = null;
    }
    const canvas = this.getCanvas();
    if (canvas && canvas.off) {
      canvas.off(ZOOM_CHANGED, this._listeners.zoomChanged);
      canvas.off('mouse:wheel', this._listeners.mouseWheel);
      canvas.off('text:editing:exited', this._listeners.stopTextEditing);
      canvas.off('selection:cleared', this._listeners.stopTextEditing);
    }
    if (this.graphics && this.graphics.off) {
      this.graphics.off(ADD_TEXT, this._listeners.startTextEditing);
      this.graphics.off(TEXT_EDITING, this._listeners.startTextEditing);
      this.graphics.off(OBJECT_MODIFIED, this._listeners.stopTextEditing);
    }
  }

  /**
   * Attach zoom keyboard events
   */
  attachKeyboardZoomEvents() {
    fabric.util.addListener(document, KEY_DOWN, this._listeners.keydown);
    fabric.util.addListener(document, KEY_UP, this._listeners.keyup);
  }

  /**
   * Detach zoom keyboard events
   */
  detachKeyboardZoomEvents() {
    fabric.util.removeListener(document, KEY_DOWN, this._listeners.keydown);
    fabric.util.removeListener(document, KEY_UP, this._listeners.keyup);
  }

  /**
   * Handler when you started editing text
   * @private
   */
  _startTextEditingHandler() {
    this.isTextEditing = true;
  }

  /**
   * Handler when you stopped editing text
   * @private
   */
  _stopTextEditingHandler() {
    this.isTextEditing = false;
  }

  /**
   * Check if keyboard event target is an editable DOM element
   * @param {EventTarget|null} target - Event target
   * @returns {boolean}
   * @private
   */
  _isEditableDomTarget(target) {
    const tag = target && target.nodeName ? target.nodeName.toUpperCase() : '';

    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(target && target.isContentEditable)
    );
  }

  /**
   * Handler who turns on hand mode when the space bar is down
   * @param {KeyboardEvent} e - Event object
   * @private
   */
  _startHandModeWithSpaceBar(e) {
    const canvas = this.getCanvas();
    const activeObj = canvas && canvas.getActiveObject ? canvas.getActiveObject() : null;
    const isEditingText = this.isTextEditing || Boolean(activeObj && activeObj.isEditing);

    if (this.withSpace || isEditingText || this._isEditableDomTarget(e.target)) {
      return;
    }

    if (e.keyCode === keyCodes.SPACE) {
      if (e.preventDefault) {
        e.preventDefault();
      }
      this.withSpace = true;
      this.startHandMode();
    }
  }

  /**
   * Handler who turns off hand mode when space bar is up
   * @param {KeyboardEvent} e - Event object
   * @private
   */
  _endHandModeWithSpaceBar(e) {
    if (e.keyCode === keyCodes.SPACE && this.withSpace) {
      this.withSpace = false;
      this.endHandMode();
    }
  }

  /**
   * Start zoom-in mode
   */
  startZoomInMode() {
    if (this.zoomArea) {
      return;
    }
    this.endHandMode();
    this.zoomMode = zoomModes.ZOOM;

    const canvas = this.getCanvas();

    if (this.graphics && this.graphics.suspendObjectsInteraction) {
      this.graphics.suspendObjectsInteraction();
    } else {
      this._changeObjectsEventedState(false);
    }

    this.zoomArea = new fabric.Rect({
      left: 0,
      top: 0,
      width: 0.5,
      height: 0.5,
      stroke: 'black',
      strokeWidth: 1,
      fill: 'transparent',
      hoverCursor: 'zoom-in',
    });

    canvas.discardActiveObject();
    canvas.add(this.zoomArea);
    canvas.on('mouse:down', this._listeners.startZoom);
    canvas.selection = false;
    canvas.defaultCursor = 'zoom-in';
  }

  /**
   * End zoom-in mode
   */
  endZoomInMode() {
    this.zoomMode = zoomModes.DEFAULT;

    const canvas = this.getCanvas();
    const { startZoom, moveZoom, stopZoom } = this._listeners;

    canvas.selection = true;
    canvas.defaultCursor = 'auto';
    canvas.off({
      'mouse:down': startZoom,
      'mouse:move': moveZoom,
      'mouse:up': stopZoom,
    });

    if (this.graphics && this.graphics.resumeObjectsInteraction) {
      this.graphics.resumeObjectsInteraction();
    } else {
      this._changeObjectsEventedState(true);
    }

    canvas.remove(this.zoomArea);
    this.zoomArea = null;
  }

  /**
   * Start zoom drawing mode
   */
  start() {
    this.zoomArea = null;
    this._startPoint = null;
    this._startHandPoint = null;
  }

  /**
   * Stop zoom drawing mode
   */
  end() {
    this.endZoomInMode();
    this.endHandMode();
  }

  /**
   * Start hand mode
   */
  startHandMode() {
    // 调整尺寸模式下禁止视图平移
    if (this.graphics.getDrawingMode() === 'RESIZE') {
      return;
    }

    this.endZoomInMode();
    this.zoomMode = zoomModes.HAND;

    if (this.graphics.suspendDrawingMode) {
      this.graphics.suspendDrawingMode();
    }

    const canvas = this.getCanvas();

    if (this.graphics && this.graphics.suspendObjectsInteraction) {
      this.graphics.suspendObjectsInteraction();
    } else {
      this._changeObjectsEventedState(false);
    }

    canvas.discardActiveObject();
    canvas.off('mouse:down', this._listeners.startHand);
    canvas.on('mouse:down', this._listeners.startHand);
    canvas.selection = false;
    canvas.defaultCursor = 'grab';

    canvas.fire(HAND_STARTED);
  }

  /**
   * Stop hand mode
   */
  endHandMode() {
    const wasHandMode = this.zoomMode === zoomModes.HAND;
    this.zoomMode = zoomModes.DEFAULT;
    const canvas = this.getCanvas();

    if (canvas) {
      if (this.graphics && this.graphics.resumeObjectsInteraction) {
        this.graphics.resumeObjectsInteraction();
      } else {
        this._changeObjectsEventedState(true);
      }

      const { startHand, moveHand, stopHand } = this._listeners;
      canvas.off({
        'mouse:down': startHand,
        'mouse:move': moveHand,
        'mouse:up': stopHand,
      });
      canvas.selection = true;
      canvas.defaultCursor = 'auto';
    }

    this._startHandPoint = null;

    if (canvas && wasHandMode) {
      canvas.fire(HAND_STOPPED);
    }

    if (wasHandMode && this.graphics && this.graphics.restoreDrawingMode) {
      this.graphics.restoreDrawingMode();
    }
  }

  /**
   * onMousedown handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onMouseDownWithZoomMode({ target, e }) {
    if (target) {
      return;
    }

    const canvas = this.getCanvas();

    canvas.selection = false;

    this._startPoint = canvas.getPointer(e);
    this.zoomArea.set({ width: 0, height: 0 });

    const { moveZoom, stopZoom } = this._listeners;
    canvas.on({
      'mouse:move': moveZoom,
      'mouse:up': stopZoom,
    });
  }

  /**
   * onMousemove handler in fabric canvas
   * @param {{e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onMouseMoveWithZoomMode({ e }) {
    const canvas = this.getCanvas();
    const pointer = canvas.getPointer(e);
    const { x, y } = pointer;
    const { zoomArea, _startPoint } = this;
    const deltaX = Math.abs(x - _startPoint.x);
    const deltaY = Math.abs(y - _startPoint.y);

    if (deltaX + deltaY > MOUSE_MOVE_THRESHOLD) {
      canvas.remove(zoomArea);
      zoomArea.set(this._calcRectDimensionFromPoint(x, y));
      canvas.add(zoomArea);
    }
  }

  /**
   * Get rect dimension setting from Canvas-Mouse-Position(x, y)
   * @param {number} x - Canvas-Mouse-Position x
   * @param {number} y - Canvas-Mouse-Position Y
   * @returns {{left: number, top: number, width: number, height: number}}
   * @private
   */
  _calcRectDimensionFromPoint(x, y) {
    const canvas = this.getCanvas();
    const canvasWidth = canvas.getWidth();
    const canvasHeight = canvas.getHeight();
    const { x: startX, y: startY } = this._startPoint;
    const { min } = Math;

    const left = min(startX, x);
    const top = min(startY, y);
    const width = clamp(x, startX, canvasWidth) - left; // (startX <= x(mouse) <= canvasWidth) - left
    const height = clamp(y, startY, canvasHeight) - top; // (startY <= y(mouse) <= canvasHeight) - top

    return { left, top, width, height };
  }

  /**
   * onMouseup handler in fabric canvas
   * @private
   */
  _onMouseUpWithZoomMode() {
    let { zoomLevel } = this;
    const { zoomArea } = this;
    const { moveZoom, stopZoom } = this._listeners;
    const canvas = this.getCanvas();
    const center = this._getCenterPoint();
    const { x, y } = center;

    if (!this._isMaxZoomLevel()) {
      this._centerPoints.push({
        x,
        y,
        prevZoomLevel: zoomLevel,
        zoomLevel: zoomLevel + 1,
      });
      zoomLevel += 1;
      canvas.zoomToPoint({ x, y }, zoomLevel);

      this._fireZoomChanged(canvas, zoomLevel);

      this.zoomLevel = zoomLevel;
    }

    canvas.off({
      'mouse:move': moveZoom,
      'mouse:up': stopZoom,
    });

    canvas.remove(zoomArea);
    this._startPoint = null;
  }

  _getBaseContentDimension() {
    if (this.graphics && !this.graphics.canvasImage && this.graphics.getArtboard) {
      const artboard = this.graphics.getArtboard();
      if (artboard && artboard.width > 0 && artboard.height > 0) {
        return { width: artboard.width, height: artboard.height };
      }
    }
    const canvasImage = this.getCanvasImage();
    if (canvasImage && canvasImage.getBoundingRect) {
      const { width, height } = canvasImage.getBoundingRect();
      if (width > 0 && height > 0) {
        return { width, height };
      }
    }
    const canvas = this.getCanvas();

    return canvas && canvas.width > 0 && canvas.height > 0
      ? { width: canvas.width, height: canvas.height }
      : null;
  }

  _hasZoomableContent() {
    const dim = this._getBaseContentDimension();

    return Boolean(dim && dim.width > 0 && dim.height > 0);
  }

  _getAspectRatio() {
    const dim = this._getBaseContentDimension();
    if (dim && dim.height > 0) {
      return dim.width / dim.height;
    }

    return 1;
  }

  /**
   * Get center point
   * @returns {{x: number, y: number}}
   * @private
   */
  _getCenterPoint() {
    const { left, top, width, height } = this.zoomArea;
    const { x, y } = this._startPoint;
    const aspectRatio = this._getAspectRatio();

    if (width < MOUSE_MOVE_THRESHOLD && height < MOUSE_MOVE_THRESHOLD) {
      return { x, y };
    }

    return width > height
      ? { x: left + (aspectRatio * height) / 2, y: top + height / 2 }
      : { x: left + width / 2, y: top + width / aspectRatio / 2 };
  }

  /**
   * Zoom the canvas
   * @param {{x: number, y: number}} center - center of zoom
   * @param {?number} zoomLevel - zoom level
   */
  zoom({ x, y }, zoomLevel = this.zoomLevel) {
    const canvas = this.getCanvas();
    const centerPoints = this._centerPoints;

    for (let i = centerPoints.length - 1; i >= 0; i -= 1) {
      if (centerPoints[i].zoomLevel < zoomLevel) {
        break;
      }

      const { x: prevX, y: prevY, prevZoomLevel } = centerPoints.pop();

      canvas.zoomToPoint({ x: prevX, y: prevY }, prevZoomLevel);
      this.zoomLevel = prevZoomLevel;
    }

    canvas.zoomToPoint({ x, y }, zoomLevel);
    if (!this._isDefaultZoomLevel(zoomLevel)) {
      this._centerPoints.push({
        x,
        y,
        zoomLevel,
        prevZoomLevel: this.zoomLevel,
      });
    }
    this.zoomLevel = zoomLevel;

    this._fireZoomChanged(canvas, zoomLevel);
  }

  /**
   * Apply zoom level around viewport center
   * @param {number} nextZoomLevel - Target zoom level
   * @private
   */
  _applyPresetZoom(nextZoomLevel) {
    const canvas = this.getCanvas();
    this.zoomLevel = nextZoomLevel;

    if (this._isDefaultZoomLevel(nextZoomLevel)) {
      this._centerPoints = [];
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    } else {
      const center = canvas.getVpCenter();
      canvas.zoomToPoint({ x: center.x, y: center.y }, nextZoomLevel);
    }

    this._fireZoomChanged(canvas, nextZoomLevel);
  }

  /**
   * Zoom in one step using smooth preset levels
   */
  zoomIn() {
    // 调整尺寸模式下禁止缩放画布
    if (this.graphics.getDrawingMode() === 'RESIZE' || this._isMaxZoomLevel()) {
      return;
    }
    const nextPreset = ZOOM_PRESETS.find((level) => level > this.zoomLevel + ZOOM_EPSILON);
    const nextZoomLevel = nextPreset || MAX_ZOOM_LEVEL;

    this._applyPresetZoom(nextZoomLevel);
  }

  /**
   * Zoom out one step using smooth preset levels
   */
  zoomOut() {
    // 调整尺寸模式下禁止缩放画布
    if (this.graphics.getDrawingMode() === 'RESIZE' || this.zoomLevel <= MIN_ZOOM_LEVEL) {
      return;
    }
    let nextZoomLevel = MIN_ZOOM_LEVEL;
    for (let i = ZOOM_PRESETS.length - 1; i >= 0; i -= 1) {
      if (ZOOM_PRESETS[i] < this.zoomLevel - ZOOM_EPSILON) {
        nextZoomLevel = ZOOM_PRESETS[i];
        break;
      }
    }

    this._applyPresetZoom(nextZoomLevel);
  }

  /**
   * Zoom reset
   */
  resetZoom() {
    const canvas = this.getCanvas();

    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    this.zoomLevel = DEFAULT_ZOOM_LEVEL;
    this._centerPoints = [];

    this._fireZoomChanged(canvas, this.zoomLevel);
  }

  /**
   * Whether zoom level is max
   * @returns {boolean}
   * @private
   */
  _isMaxZoomLevel() {
    return this.zoomLevel >= MAX_ZOOM_LEVEL;
  }

  /**
   * Move point of zoom
   * @param {{x: number, y: number}} delta - move amount
   * @private
   */
  _movePointOfZoom({ x: deltaX, y: deltaY }) {
    const centerPoints = this._centerPoints;

    if (!centerPoints.length) {
      return;
    }

    const canvas = this.getCanvas();
    const { zoomLevel } = this;

    const point = centerPoints.pop();
    const { x: originX, y: originY, prevZoomLevel } = point;
    const x = originX - deltaX;
    const y = originY - deltaY;

    canvas.zoomToPoint({ x: originX, y: originY }, prevZoomLevel);
    canvas.zoomToPoint({ x, y }, zoomLevel);
    centerPoints.push({ x, y, prevZoomLevel, zoomLevel });

    this._fireZoomChanged(canvas, zoomLevel);
  }

  /**
   * Get pointer coordinates from mouse or touch event
   * @param {MouseEvent|TouchEvent} e - event
   * @returns {{x: number, y: number}} - point coordinates
   * @private
   */
  _getEventPointer(e) {
    if (e.touches && e.touches[0]) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }

    return { x: e.clientX, y: e.clientY };
  }

  /**
   * onMouseDown handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onMouseDownWithHandMode({ target, e }) {
    if (target) {
      return;
    }

    const canvas = this.getCanvas();

    if (this.zoomLevel <= MIN_ZOOM_LEVEL) {
      return;
    }

    canvas.selection = false;
    canvas.defaultCursor = 'grabbing';
    if (canvas.setCursor) {
      canvas.setCursor('grabbing');
    }

    this._startHandPoint = this._getEventPointer(e);

    const { moveHand, stopHand } = this._listeners;
    canvas.on({
      'mouse:move': moveHand,
      'mouse:up': stopHand,
    });
  }

  /**
   * onMouseMove handler in fabric canvas
   * @param {{e: MouseEvent}} fEvent - Fabric event
   * @private
   */
  _onMouseMoveWithHandMode({ e }) {
    if (!this._startHandPoint) {
      return;
    }
    const canvas = this.getCanvas();
    const currentPoint = this._getEventPointer(e);
    const deltaX = currentPoint.x - this._startHandPoint.x;
    const deltaY = currentPoint.y - this._startHandPoint.y;

    canvas.relativePan(new fabric.Point(deltaX, deltaY));
    this._startHandPoint = currentPoint;

    this._fireZoomChanged(canvas, this.zoomLevel);
  }

  /**
   * onMouseUp handler in fabric canvas
   * @private
   */
  _onMouseUpWithHandMode() {
    const canvas = this.getCanvas();
    const { moveHand, stopHand } = this._listeners;

    canvas.off({
      'mouse:move': moveHand,
      'mouse:up': stopHand,
    });

    this._startHandPoint = null;
    if (this.zoomMode === zoomModes.HAND) {
      canvas.defaultCursor = 'grab';
      if (canvas.setCursor) {
        canvas.setCursor('grab');
      }
    }
  }

  /**
   * Sync zoomed canvas backstore and CSS wrapper dimensions
   * @param {number} zoomLevel - Zoom level
   * @param {Object} fallbackViewport - Fallback viewport boundaries
   * @returns {Object} updated viewport boundaries
   * @private
   */
  _syncZoomedDisplay(zoomLevel, fallbackViewport) {
    const canvas = this.getCanvas();
    const contentDim = this._getBaseContentDimension();
    if (!contentDim) {
      return fallbackViewport;
    }

    const { width: newCssWidth, height: newCssHeight } = this._getZoomedDisplayDimension(zoomLevel);
    const baseDimension = this.graphics._calcMaxDimension(contentDim.width, contentDim.height);

    this.graphics.setCanvasBackstoreDimension({
      width: zoomLevel < DEFAULT_ZOOM_LEVEL ? baseDimension.width : newCssWidth,
      height: zoomLevel < DEFAULT_ZOOM_LEVEL ? baseDimension.height : newCssHeight,
    });
    this.syncCanvasDomDimension(newCssWidth, newCssHeight);
    this.graphics.setCanvasCssDimension({
      width: '100%',
      height: '100%',
      'max-width': `${newCssWidth}px`,
      'max-height': `${newCssHeight}px`,
    });
    canvas.calcOffset();

    return canvas.calcViewportBoundaries();
  }

  /**
   * Update horizontal and vertical zoom scrollbars
   * @param {Object} viewport - Canvas viewport boundaries
   * @private
   */
  _updateScrollBars(viewport) {
    const canvas = this.getCanvas();
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const { tl, tr, bl } = viewport;
    const viewportWidth = tr.x - tl.x;
    const viewportHeight = bl.y - tl.y;

    const horizontalScrollWidth = (viewportWidth * viewportWidth) / canvasWidth;
    const horizontalScrollHeight = viewportHeight * DEFAULT_HORIZONTAL_SCROLL_RATIO.SIZE;
    const horizontalScrollLeft = clamp(
      tl.x + (tl.x / canvasWidth) * viewportWidth,
      tl.x,
      tr.x - horizontalScrollWidth
    );

    this._horizontalScroll.set({
      left: horizontalScrollLeft,
      top: bl.y - horizontalScrollHeight - viewportHeight * DEFAULT_HORIZONTAL_SCROLL_RATIO.MARGIN,
      width: horizontalScrollWidth,
      height: horizontalScrollHeight,
      rx: viewportHeight * DEFAULT_HORIZONTAL_SCROLL_RATIO.BORDER_RADIUS,
      ry: viewportHeight * DEFAULT_HORIZONTAL_SCROLL_RATIO.BORDER_RADIUS,
    });

    const verticalScrollWidth = viewportWidth * DEFAULT_VERTICAL_SCROLL_RATIO.SIZE;
    const verticalScrollHeight = (viewportHeight * viewportHeight) / canvasHeight;
    const verticalScrollTop = clamp(
      tl.y + (tl.y / canvasHeight) * viewportHeight,
      tr.y,
      bl.y - verticalScrollHeight
    );

    this._verticalScroll.set({
      left: tr.x - verticalScrollWidth - viewportWidth * DEFAULT_VERTICAL_SCROLL_RATIO.MARGIN,
      top: verticalScrollTop,
      width: verticalScrollWidth,
      height: verticalScrollHeight,
      rx: viewportWidth * DEFAULT_VERTICAL_SCROLL_RATIO.BORDER_RADIUS,
      ry: viewportWidth * DEFAULT_VERTICAL_SCROLL_RATIO.BORDER_RADIUS,
    });

    this._addScrollBar();
  }

  /**
   * onChangeZoom handler in fabric canvas
   * @private
   */
  _changeScrollState({ viewport, zoomLevel, fromWheel = false }) {
    const canvas = this.getCanvas();

    canvas.remove(this._verticalScroll);
    canvas.remove(this._horizontalScroll);

    const isResizeMode = this.graphics.getDrawingMode() === 'RESIZE';

    if (this._isDefaultZoomLevel(zoomLevel)) {
      if (!fromWheel && !isResizeMode) {
        this.graphics.adjustCanvasDimension();
      }
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.calcOffset();
      canvas.renderAll();

      return;
    }

    if (fromWheel || isResizeMode) {
      canvas.calcOffset();
      canvas.renderAll();

      return;
    }

    const updatedViewport = this._syncZoomedDisplay(zoomLevel, viewport);
    this._updateScrollBars(updatedViewport);
  }

  /**
   * Get available display dimension for zoomed canvas.
   * @returns {{width: number, height: number}} available display dimension
   * @private
   */
  _getAvailableDisplayDimension() {
    const canvas = this.getCanvas();
    const { wrapperEl } = canvas;
    let { cssMaxWidth: width, cssMaxHeight: height } = this.graphics;

    if (wrapperEl && wrapperEl.closest) {
      const editorWrap = wrapperEl.closest('.tui-image-editor-wrap');

      if (editorWrap) {
        width = editorWrap.clientWidth || width;
        height = editorWrap.clientHeight || height;
      }
    }

    return { width, height };
  }

  /**
   * Get display dimension for current zoom level.
   * @param {number} zoomLevel - zoom level
   * @returns {{width: number, height: number}} zoomed display dimension
   * @private
   */
  _getZoomedDisplayDimension(zoomLevel) {
    const contentDim = this._getBaseContentDimension() || { width: 1, height: 1 };
    const baseDimension = this.graphics._calcMaxDimension(contentDim.width, contentDim.height);

    if (zoomLevel < DEFAULT_ZOOM_LEVEL) {
      return {
        width: Math.round(baseDimension.width * zoomLevel),
        height: Math.round(baseDimension.height * zoomLevel),
      };
    }

    const availableDimension = this._getAvailableDisplayDimension();
    const targetDimension = {
      width: Math.max(baseDimension.width, availableDimension.width),
      height: Math.max(baseDimension.height, availableDimension.height),
    };
    const progress = clamp(
      (zoomLevel - DEFAULT_ZOOM_LEVEL) / (MAX_ZOOM_LEVEL - DEFAULT_ZOOM_LEVEL),
      0,
      1
    );

    const displayDimension = {
      width: Math.round(
        baseDimension.width + (targetDimension.width - baseDimension.width) * progress
      ),
      height: Math.round(
        baseDimension.height + (targetDimension.height - baseDimension.height) * progress
      ),
    };

    return {
      width: Math.max(displayDimension.width, Math.round(baseDimension.width * zoomLevel)),
      height: Math.max(displayDimension.height, Math.round(baseDimension.height * zoomLevel)),
    };
  }

  /**
   * Handle mouse wheel event for zoom in/out
   * @param {{e: WheelEvent}} opt - Fabric event object
   * @private
   */
  // eslint-disable-next-line complexity
  _onMouseWheel(opt) {
    const canvas = this.getCanvas();
    if (!this._hasZoomableContent()) {
      return;
    }

    // 调整尺寸模式下禁止滚轮缩放
    if (this.graphics.getDrawingMode() === 'RESIZE') {
      return;
    }

    opt.e.preventDefault();
    opt.e.stopPropagation();

    const delta = opt.e.deltaY;
    const pointer = canvas.getPointer(opt.e);
    let nextZoomLevel = this.zoomLevel;

    if (delta < 0) {
      // 向上滚动，按相对倍率平滑放大
      nextZoomLevel = Math.min(this.zoomLevel * WHEEL_ZOOM_FACTOR, MAX_ZOOM_LEVEL);
    } else if (delta > 0) {
      // 向下滚动，按相对倍率平滑缩小
      nextZoomLevel = Math.max(this.zoomLevel / WHEEL_ZOOM_FACTOR, MIN_ZOOM_LEVEL);
    }
    nextZoomLevel = Math.round(nextZoomLevel * 100) / 100;
    if (Math.abs(nextZoomLevel - DEFAULT_ZOOM_LEVEL) <= 0.03) {
      nextZoomLevel = DEFAULT_ZOOM_LEVEL;
    }

    if (nextZoomLevel !== this.zoomLevel) {
      if (this._isDefaultZoomLevel(nextZoomLevel)) {
        this._centerPoints = [];
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      } else {
        canvas.zoomToPoint({ x: pointer.x, y: pointer.y }, nextZoomLevel);
      }
      this.zoomLevel = nextZoomLevel;
      this._fireZoomChanged(canvas, this.zoomLevel, true);
    }
  }

  /**
   * Change objects 'evented' state
   * @param {boolean} [evented=true] - objects 'evented' state
   */
  _changeObjectsEventedState(evented = true) {
    const canvas = this.getCanvas();

    canvas.forEachObject((obj) => {
      // {@link http://fabricjs.com/docs/fabric.Object.html#evented}
      obj.evented = evented;
    });
  }

  /**
   * Add scroll bar and set remove timer
   */
  _addScrollBar() {
    const canvas = this.getCanvas();

    canvas.add(this._horizontalScroll);
    canvas.add(this._verticalScroll);

    if (this.scrollBarTid) {
      clearTimeout(this.scrollBarTid);
    }

    this.scrollBarTid = setTimeout(() => {
      if (canvas && canvas.remove) {
        canvas.remove(this._horizontalScroll);
        canvas.remove(this._verticalScroll);
      }
    }, 3000);
  }

  /**
   * Check zoom level is default zoom level (1.0)
   * @param {number} zoomLevel - zoom level
   * @returns {boolean} - whether zoom level is 1.0
   */
  _isDefaultZoomLevel(zoomLevel) {
    return zoomLevel === DEFAULT_ZOOM_LEVEL;
  }

  /**
   * Fire 'zoomChanged' event
   * @param {fabric.Canvas} canvas - fabric canvas
   * @param {number} zoomLevel - 'zoomChanged' event params
   * @param {boolean} [fromWheel=false] - whether triggered from mouse wheel
   */
  _fireZoomChanged(canvas, zoomLevel, fromWheel = false) {
    canvas.fire(ZOOM_CHANGED, { viewport: canvas.calcViewportBoundaries(), zoomLevel, fromWheel });
  }

  /**
   * Get zoom mode
   */
  get mode() {
    return this.zoomMode;
  }
}

export default Zoom;
