import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import Component from '@/interface/component';
import ArrowLine from '@/extension/arrowLine';
import { eventNames, componentNames } from '@/consts';

/**
 * Line
 * @class Line
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @ignore
 */
class Line extends Component {
  constructor(graphics) {
    super(componentNames.LINE, graphics);

    /**
     * Brush width
     * @type {number}
     * @private
     */
    this._width = 12;

    /**
     * fabric.Color instance for brush color
     * @type {fabric.Color}
     * @private
     */
    this._oColor = new fabric.Color('rgba(0, 0, 0, 0.5)');

    /**
     * Listeners
     * @type {object.<string, function>}
     * @private
     */
    this._listeners = {
      mousedown: this._onFabricMouseDown.bind(this),
      mousemove: this._onFabricMouseMove.bind(this),
      mouseup: this._onFabricMouseUp.bind(this),
    };
  }

  /**
   * Start drawing line mode
   * @param {{width: ?number, color: ?string}} [setting] - Brush width & color
   */
  setHeadOption(setting = {}) {
    const {
      arrowType = {
        head: null,
        tail: null,
      },
    } = setting;

    this._arrowType = arrowType;
  }

  /**
   * Start drawing line mode
   * @param {{width: ?number, color: ?string}} [setting] - Brush width & color
   */
  start(setting = {}) {
    const canvas = this.getCanvas();

    canvas.defaultCursor = 'crosshair';
    canvas.selection = false;

    this.setHeadOption(setting);
    this.setBrush(setting);

    if (this.graphics && this.graphics.suspendObjectsInteraction) {
      this.graphics.suspendObjectsInteraction();
    } else {
      canvas.forEachObject((obj) => {
        obj.set({
          evented: false,
        });
      });
    }

    canvas.on({
      'mouse:down': this._listeners.mousedown,
    });
  }

  /**
   * Set brush
   * @param {{width: ?number, color: ?string}} [setting] - Brush width & color
   */
  setBrush(setting) {
    const canvas = this.getCanvas();

    if (!canvas.freeDrawingBrush || canvas.freeDrawingBrush.constructor !== fabric.PencilBrush) {
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    }
    const brush = canvas.freeDrawingBrush;

    setting = setting || {};
    this._width = setting.width || this._width;

    if (setting.color) {
      this._oColor = new fabric.Color(setting.color);
    }
    brush.width = this._width;
    brush.color = this._oColor.toRgba();
  }

  /**
   * End drawing line mode
   */
  end() {
    const canvas = this.getCanvas();

    if (canvas) {
      canvas.defaultCursor = 'default';
      canvas.selection = true;

      if (this.graphics && this.graphics.resumeObjectsInteraction) {
        this.graphics.resumeObjectsInteraction();
      } else {
        canvas.forEachObject((obj) => {
          obj.set({
            evented: true,
          });
        });
      }

      canvas.off({
        'mouse:down': this._listeners.mousedown,
        'mouse:move': this._listeners.mousemove,
        'mouse:up': this._listeners.mouseup,
      });

      if (this._line) {
        canvas.remove(this._line);
        this._line = null;
      }
    }
  }

  /**
   * Mousedown event handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event object
   * @private
   */
  _onFabricMouseDown(fEvent) {
    const canvas = this.getCanvas();
    const { x, y } = canvas.getPointer(fEvent.e);
    const points = [x, y, x, y];

    this._line = new ArrowLine(points, {
      stroke: this._oColor.toRgba(),
      strokeWidth: this._width,
      arrowType: this._arrowType,
      evented: false,
    });

    this._line.set(this.graphics.getScaledSelectionStyle());

    canvas.add(this._line);

    canvas.on({
      'mouse:move': this._listeners.mousemove,
      'mouse:up': this._listeners.mouseup,
    });
  }

  /**
   * Mousemove event handler in fabric canvas
   * @param {{target: fabric.Object, e: MouseEvent}} fEvent - Fabric event object
   * @private
   */
  _onFabricMouseMove(fEvent) {
    if (!this._line) {
      return;
    }
    const canvas = this.getCanvas();
    const pointer = canvas.getPointer(fEvent.e);
    let x2 = pointer.x;
    let y2 = pointer.y;

    // 按住 Shift 吸附 0°/45°/90° 正交角度
    if (fEvent.e && fEvent.e.shiftKey) {
      const dx = x2 - this._line.x1;
      const dy = y2 - this._line.y1;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        x2 = this._line.x1 + Math.cos(snappedAngle) * dist;
        y2 = this._line.y1 + Math.sin(snappedAngle) * dist;
      }
    }

    this._line.set({ x2, y2 });

    this._line.setCoords();

    canvas.requestRenderAll();
  }

  /**
   * Mouseup event handler in fabric canvas
   * @private
   */
  _onFabricMouseUp() {
    const canvas = this.getCanvas();

    if (this._line) {
      const line = this._createLineEventObjectProperties();
      if (line.width <= 0 && line.height <= 0) {
        canvas.remove(this._line);
      } else {
        this.fire(eventNames.ADD_OBJECT, line);
        this.fire(eventNames.OBJECT_ADDED, line);
      }
      this._line = null;
    }

    canvas.off({
      'mouse:move': this._listeners.mousemove,
      'mouse:up': this._listeners.mouseup,
    });
  }

  /**
   * create line event object properties
   * @returns {Object} properties line object
   * @private
   */
  _createLineEventObjectProperties() {
    const params = this.graphics.createObjectProperties(this._line);
    const { x1, x2, y1, y2 } = this._line;

    return extend({}, params, {
      startPosition: {
        x: x1,
        y: y1,
      },
      endPosition: {
        x: x2,
        y: y2,
      },
    });
  }
}

export default Line;
