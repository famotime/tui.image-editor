import forEachArray from 'tui-code-snippet/collection/forEachArray';
import Colorpicker from '@/ui/tools/colorpicker';
import Range from '@/ui/tools/range';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/shape';
import { toInteger, assignmentForDestroy } from '@/util';
import { defaultShapeStrokeValues, eventNames, selectorNames } from '@/consts';

const SHAPE_DEFAULT_OPTION = {
  stroke: '#ffbb3b',
  fill: '',
  strokeWidth: 3,
};

/**
 * Shape ui class
 * @class
 * @ignore
 */
class Shape extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'shape',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });
    this.type = null;
    this.options = SHAPE_DEFAULT_OPTION;

    this._els = {
      shapeSelectButton: this.selector('.tie-shape-button'),
      shapeColorButton: this.selector('.tie-shape-color-button'),
      strokeRange: new Range(
        {
          slider: this.selector('.tie-stroke-range'),
          input: this.selector('.tie-stroke-range-value'),
        },
        defaultShapeStrokeValues
      ),
      fillColorpicker: new Colorpicker(this.selector('.tie-color-fill'), {
        defaultColor: '',
        toggleDirection: this.toggleDirection,
        usageStatistics: this.usageStatistics,
      }),
      strokeColorpicker: new Colorpicker(this.selector('.tie-color-stroke'), {
        defaultColor: '#ffbb3b',
        toggleDirection: this.toggleDirection,
        usageStatistics: this.usageStatistics,
      }),
    };

    this.colorPickerControls.push(this._els.fillColorpicker);
    this.colorPickerControls.push(this._els.strokeColorpicker);

    this.colorPickerInputBoxes = [];
    this.colorPickerInputBoxes.push(
      this._els.fillColorpicker.colorpickerElement.querySelector(
        selectorNames.COLOR_PICKER_INPUT_BOX
      )
    );
    this.colorPickerInputBoxes.push(
      this._els.strokeColorpicker.colorpickerElement.querySelector(
        selectorNames.COLOR_PICKER_INPUT_BOX
      )
    );
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeEvent();
    this._els.strokeRange.destroy();
    this._els.fillColorpicker.destroy();
    this._els.strokeColorpicker.destroy();

    assignmentForDestroy(this);
  }

  /**
   * Add event for shape
   * @param {Object} actions - actions for shape
   *   @param {Function} actions.changeShape - change shape mode
   *   @param {Function} actions.setDrawingShape - set drawing shape
   */
  addEvent(actions) {
    this.eventHandler.shapeTypeSelected = this._changeShapeHandler.bind(this);
    this.actions = actions;

    this._els.shapeSelectButton.addEventListener('click', this.eventHandler.shapeTypeSelected);
    this._els.strokeRange.on('change', this._changeStrokeRangeHandler.bind(this));
    this._els.fillColorpicker.on('change', this._changeFillColorHandler.bind(this));
    this._els.strokeColorpicker.on('change', this._changeStrokeColorHandler.bind(this));
    this._els.fillColorpicker.on('changeShow', this.colorPickerChangeShow.bind(this));
    this._els.strokeColorpicker.on('changeShow', this.colorPickerChangeShow.bind(this));

    forEachArray(
      this.colorPickerInputBoxes,
      (inputBox) => {
        inputBox.addEventListener(eventNames.FOCUS, this._onStartEditingInputBox.bind(this));
        inputBox.addEventListener(eventNames.BLUR, this._onStopEditingInputBox.bind(this));
      },
      this
    );
  }

  /**
   * Remove event
   * @private
   */
  _removeEvent() {
    this._els.shapeSelectButton.removeEventListener('click', this.eventHandler.shapeTypeSelected);
    this._els.strokeRange.off();
    this._els.fillColorpicker.off();
    this._els.strokeColorpicker.off();

    forEachArray(
      this.colorPickerInputBoxes,
      (inputBox) => {
        inputBox.removeEventListener(eventNames.FOCUS, this._onStartEditingInputBox.bind(this));
        inputBox.removeEventListener(eventNames.BLUR, this._onStopEditingInputBox.bind(this));
      },
      this
    );
  }

  /**
   * Set Shape status
   * @param {Object} options - options of shape status
   *   @param {string} strokeWidth - stroke width
   *   @param {string} strokeColor - stroke color
   *   @param {string} fillColor - fill color
   */
  setShapeStatus({ strokeWidth, strokeColor, fillColor }) {
    this._els.strokeRange.value = strokeWidth;
    this._els.strokeColorpicker.color = strokeColor;
    this._els.fillColorpicker.color = fillColor;
    this.options.stroke = strokeColor;
    this.options.fill = fillColor;
    this.options.strokeWidth = strokeWidth;

    this.actions.setDrawingShape(this.type, this.options);
    this._fireConfigChanged();
  }

  /**
   * 更新形状按钮组选中高亮态
   * @param {?string} shapeType - 当前激活的形状类型
   * @private
   */
  _setActiveShapeButton(shapeType) {
    const buttons = this._els.shapeSelectButton.querySelectorAll('.tui-image-editor-button');
    forEachArray(buttons, (btn) => {
      btn.classList.remove('active');
    });
    this._els.shapeSelectButton.classList.remove('circle', 'triangle', 'rect');

    if (shapeType) {
      this._els.shapeSelectButton.classList.add(shapeType);
      const activeBtn = this._els.shapeSelectButton.querySelector(
        `.tui-image-editor-button.${shapeType}`
      );
      if (activeBtn) {
        activeBtn.classList.add('active');
      }
    }
  }

  /**
   * Executed when the menu starts.
   * @param {boolean} [discardSelection=true] - whether to discard current selection
   */
  changeStartMode(discardSelection = true) {
    this.actions.stopDrawingMode();
    if (discardSelection && this.actions.discardSelection) {
      this.actions.discardSelection();
    }
    const nextType = this.savedType || 'rect';
    this.type = nextType;
    this._setActiveShapeButton(nextType);
    if (this.actions.setShapeModeSelectable) {
      this.actions.setShapeModeSelectable();
    } else if (this.actions.changeSelectableAll) {
      this.actions.changeSelectableAll(false);
    }
    this.actions.modeChange('shape');
    this.actions.setDrawingShape(this.type, this.options);
  }

  /**
   * Returns the menu to its default state.
   */
  changeStandbyMode() {
    this.type = null;
    if (this.actions && this.actions.stopDrawingMode) {
      this.actions.stopDrawingMode();
    }
    if (this.actions && this.actions.changeSelectableAll) {
      this.actions.changeSelectableAll(true);
    }
    this._setActiveShapeButton(null);
  }

  /**
   * set range stroke max value
   * @param {number} maxValue - expect max value for change
   */
  setMaxStrokeValue(maxValue) {
    let strokeMaxValue = maxValue;
    if (strokeMaxValue <= 0) {
      strokeMaxValue = defaultShapeStrokeValues.max;
    }
    this._els.strokeRange.max = strokeMaxValue;
  }

  /**
   * Set stroke value
   * @param {number} value - expect value for strokeRange change
   */
  setStrokeValue(value) {
    this._els.strokeRange.value = value;
    this._els.strokeRange.trigger('change');
  }

  /**
   * Get stroke value
   * @returns {number} - stroke range value
   */
  getStrokeValue() {
    return this._els.strokeRange.value;
  }

  /**
   * Change icon color
   * @param {object} event - add button event object
   * @private
   */
  _changeShapeHandler(event) {
    const button = event.target.closest('.tui-image-editor-button');
    if (button) {
      this.actions.stopDrawingMode();
      this.actions.discardSelection();
      const shapeType = this.getButtonType(button, ['circle', 'triangle', 'rect']);

      if (this.type === shapeType) {
        this.changeStandbyMode();

        return;
      }
      this.type = shapeType;
      this.savedType = shapeType;
      this._setActiveShapeButton(shapeType);
      if (this.actions.setShapeModeSelectable) {
        this.actions.setShapeModeSelectable();
      } else if (this.actions.changeSelectableAll) {
        this.actions.changeSelectableAll(false);
      }
      this.actions.modeChange('shape');
      this._fireConfigChanged();
    }
  }

  /**
   * Change stroke range
   * @param {number} value - stroke range value
   * @param {boolean} isLast - Is last change
   * @private
   */
  _changeStrokeRangeHandler(value, isLast) {
    this.options.strokeWidth = toInteger(value);
    this.actions.changeShape(
      {
        strokeWidth: value,
      },
      !isLast
    );

    this.actions.setDrawingShape(this.type, this.options);
    this._fireConfigChanged();
  }

  /**
   * Change shape color
   * @param {string} color - fill color
   * @private
   */
  _changeFillColorHandler(color) {
    color = color || 'transparent';
    this.options.fill = color;
    this.actions.changeShape({
      fill: color,
    });
    this.actions.setDrawingShape(this.type, this.options);
    this._fireConfigChanged();
  }

  /**
   * Change shape stroke color
   * @param {string} color - fill color
   * @private
   */
  _changeStrokeColorHandler(color) {
    color = color || 'transparent';
    this.options.stroke = color;
    this.actions.changeShape({
      stroke: color,
    });
    this.actions.setDrawingShape(this.type, this.options);
    this._fireConfigChanged();
  }

  /**
   * 触发配置变更事件
   * @private
   */
  _fireConfigChanged() {
    this.fire('toolConfigChanged', this.getPersistentConfig());
  }

  /**
   * 获取形状持久化配置
   * @returns {Object}
   */
  getPersistentConfig() {
    return {
      type: this.type || this.savedType || 'rect',
      stroke: this.options.stroke,
      fill: this.options.fill,
      strokeWidth: this.options.strokeWidth,
    };
  }

  /**
   * 恢复形状持久化配置
   * @param {Object} [config] - 配置项
   */
  setPersistentConfig(config = {}) {
    if (config.type) {
      this.savedType = config.type;
    }
    if (config.stroke) {
      this.options.stroke = config.stroke;
      this._els.strokeColorpicker.color = config.stroke;
    }
    if (typeof config.fill === 'string') {
      this.options.fill = config.fill;
      this._els.fillColorpicker.color = config.fill;
    }
    if (typeof config.strokeWidth === 'number') {
      this.options.strokeWidth = config.strokeWidth;
      this._els.strokeRange.value = config.strokeWidth;
    }
  }
}

export default Shape;
