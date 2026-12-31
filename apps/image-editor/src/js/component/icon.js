import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import forEach from 'tui-code-snippet/collection/forEach';
import Component from '@/interface/component';
import {
  eventNames as events,
  rejectMessages,
  componentNames,
  drawingModes,
  zoomModes,
} from '@/consts';

const pathMap = {
  arrow: 'M 0 90 H 105 V 120 L 160 60 L 105 0 V 30 H 0 Z',
  cancel:
    'M 0 30 L 30 60 L 0 90 L 30 120 L 60 90 L 90 120 L 120 90 ' +
    'L 90 60 L 120 30 L 90 0 L 60 30 L 30 0 Z',
};

/**
 * Icon
 * @class Icon
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @ignore
 */
class Icon extends Component {
  constructor(graphics) {
    super(componentNames.ICON, graphics);

    /**
     * Default icon color
     * @type {string}
     */
    this._oColor = '#000000';

    /**
     * Path value of each icon type
     * @type {Object}
     */
    this._pathMap = pathMap;

    /**
     * Type of the drawing icon
     * @type {string}
     * @private
     */
    this._type = null;

    /**
     * Color of the drawing icon
     * @type {string}
     * @private
     */
    this._iconColor = null;

    /**
     * Event handler list
     * @type {Object}
     * @private
     */
    this._handlers = {
      mousedown: this._onFabricMouseDown.bind(this),
      mousemove: this._onFabricMouseMove.bind(this),
      mouseup: this._onFabricMouseUp.bind(this),
      selectionChanged: this._onSelectionChanged.bind(this),
    };
  }

  /**
   * Set states of the current drawing shape
   * @ignore
   * @param {string} type - Icon type ('arrow', 'cancel', custom icon name)
   * @param {string} iconColor - Icon foreground color
   */
  setStates(type, iconColor) {
    this._type = type;
    this._iconColor = iconColor;
  }

  /**
   * Start to draw the icon on canvas
   * @ignore
   */
  start() {
    const canvas = this.getCanvas();
    const isHandMode = this._isHandMode();

    if (!isHandMode && this.graphics && this.graphics.setIconModeSelectable) {
      this.graphics.setIconModeSelectable();
    }

    const activeObject = canvas.getActiveObject();
    if (!isHandMode) {
      canvas.defaultCursor =
        activeObject && activeObject.selectable !== false ? 'default' : 'crosshair';
    }
    canvas.selection = false;
    canvas.on({
      'mouse:down': this._handlers.mousedown,
      'selection:created': this._handlers.selectionChanged,
      'selection:updated': this._handlers.selectionChanged,
      'selection:cleared': this._handlers.selectionChanged,
    });
  }

  /**
   * End to draw the icon on canvas
   * @ignore
   */
  end() {
    const canvas = this.getCanvas();

    if (canvas) {
      if (!this.graphics || this.graphics.getZoomMode() !== zoomModes.HAND) {
        canvas.defaultCursor = 'default';
      }
      canvas.selection = true;
      canvas.off({
        'mouse:down': this._handlers.mousedown,
        'mouse:move': this._handlers.mousemove,
        'mouse:up': this._handlers.mouseup,
        'selection:created': this._handlers.selectionChanged,
        'selection:updated': this._handlers.selectionChanged,
        'selection:cleared': this._handlers.selectionChanged,
      });
    }
    this._icon = null;
  }

  /**
   * Add icon
   * @param {string} type - Icon type
   * @param {Object} options - Icon options
   *      @param {string} [options.fill] - Icon foreground color
   *      @param {string} [options.left] - Icon x position
   *      @param {string} [options.top] - Icon y position
   * @returns {Promise}
   */
  add(type, options) {
    return new Promise((resolve, reject) => {
      const canvas = this.getCanvas();
      const path = this._pathMap[type];
      const selectionStyle = this.graphics.getScaledSelectionStyle();
      const icon = path ? this._createIcon(path) : null;
      this._icon = icon;

      if (!icon) {
        reject(rejectMessages.invalidParameters);

        return;
      }

      icon.set(
        extend(
          {
            type: 'icon',
            fill: this._oColor,
            perPixelTargetFind: true,
          },
          selectionStyle,
          options,
          this.graphics.controlStyle
        )
      );

      canvas.add(icon).setActiveObject(icon);

      resolve(this.graphics.createObjectProperties(icon));
    });
  }

  /**
   * Register icon paths
   * @param {{key: string, value: string}} pathInfos - Path infos
   */
  registerPaths(pathInfos) {
    forEach(
      pathInfos,
      (path, type) => {
        this._pathMap[type] = path;
      },
      this
    );
  }

  /**
   * Set icon object color
   * @param {string} color - Color to set
   * @param {fabric.Path}[obj] - Current activated path object
   */
  setColor(color, obj) {
    this._oColor = color;

    if (obj && obj.get('type') === 'icon') {
      obj.set({ fill: this._oColor });
      this.getCanvas().renderAll();
    }
  }

  /**
   * Get icon color
   * @param {fabric.Path}[obj] - Current activated path object
   * @returns {string} color
   */
  getColor(obj) {
    return obj ? obj.fill : null;
  }

  /**
   * Create icon object
   * @param {string} path - Path value to create icon
   * @returns {fabric.Path} Path object
   */
  _createIcon(path) {
    return new fabric.Path(path);
  }

  /**
   * Check whether zoom hand mode is active
   * @returns {boolean}
   * @private
   */
  _isHandMode() {
    return Boolean(this.graphics && this.graphics.getZoomMode() === zoomModes.HAND);
  }

  /**
   * Check whether ICON drawing mode is active
   * @returns {boolean}
   * @private
   */
  _isIconDrawingMode() {
    return Boolean(this.graphics && this.graphics.getDrawingMode() === drawingModes.ICON);
  }

  /**
   * Sync canvas default cursor when selection changes during icon mode
   * @private
   */
  _onSelectionChanged() {
    const canvas = this.getCanvas();
    if (!canvas || this._isHandMode()) {
      return;
    }

    const activeObject = canvas.getActiveObject();
    if (activeObject && activeObject.selectable !== false) {
      canvas.defaultCursor = 'default';
    } else if (this._isIconDrawingMode()) {
      canvas.defaultCursor = 'crosshair';
    }
  }

  /**
   * Check whether pointer is currently in a drag/pan state where drawing should be skipped
   * @param {{target: fabric.Object, e: MouseEvent}} [fEvent] - Fabric event object
   * @returns {boolean}
   * @private
   */
  _isDragState(fEvent) {
    const canvas = this.getCanvas();
    const target = fEvent && fEvent.target;
    const cursor = canvas && canvas.defaultCursor;

    if (this._isHandMode() || ['grab', 'grabbing', 'move'].indexOf(cursor) > -1) {
      return true;
    }

    return Boolean(target && target.selectable !== false);
  }

  /**
   * MouseDown event handler on canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event object
   * @private
   */
  _onFabricMouseDown(fEvent) {
    if (this._isDragState(fEvent)) {
      return;
    }

    const canvas = this.getCanvas();

    this._startPoint = canvas.getPointer(fEvent.e);
    const { x: left, y: top } = this._startPoint;

    this.add(this._type, {
      left,
      top,
      fill: this._iconColor,
    }).then(() => {
      this.fire(events.ADD_OBJECT, this.graphics.createObjectProperties(this._icon));
      canvas.on('mouse:move', this._handlers.mousemove);
      canvas.on('mouse:up', this._handlers.mouseup);
    });
  }

  /**
   * MouseMove event handler on canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event object
   * @private
   */
  _onFabricMouseMove(fEvent) {
    const canvas = this.getCanvas();

    if (!this._icon) {
      return;
    }
    const moveOriginPointer = canvas.getPointer(fEvent.e);
    const dx = Math.abs(moveOriginPointer.x - this._startPoint.x);
    const dy = Math.abs(moveOriginPointer.y - this._startPoint.y);
    if (Math.max(dx, dy) < 3) {
      return;
    }

    const scaleX = (dx * 2) / (this._icon.width || 1);
    const scaleY = (dy * 2) / (this._icon.height || 1);
    const isFreeStretch = Boolean(fEvent.e && fEvent.e.shiftKey);
    const uniformScale = Math.max(scaleX, scaleY);

    this._icon.set({
      scaleX: isFreeStretch ? scaleX : uniformScale,
      scaleY: isFreeStretch ? scaleY : uniformScale,
    });

    this._icon.setCoords();
    canvas.requestRenderAll();
  }

  /**
   * MouseUp event handler on canvas
   * @private
   */
  _onFabricMouseUp() {
    const canvas = this.getCanvas();

    if (this._icon) {
      this.fire(events.OBJECT_ADDED, this.graphics.createObjectProperties(this._icon));
      this._icon = null;
    }

    canvas.off('mouse:move', this._handlers.mousemove);
    canvas.off('mouse:up', this._handlers.mouseup);
  }
}

const IconObject = fabric.util.createClass(fabric.Path, {
  type: 'icon',
});

IconObject.fromObject = function (object, callback) {
  return fabric.Path.fromObject(object, (pathObj, isError) => {
    if (pathObj) {
      pathObj.set({ type: 'icon', perPixelTargetFind: true });
    }
    if (typeof callback === 'function') {
      callback(pathObj, isError);
    }
  });
};

fabric.Icon = IconObject;

export default Icon;
