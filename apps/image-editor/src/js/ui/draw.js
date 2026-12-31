import Colorpicker from '@/ui/tools/colorpicker';
import Range from '@/ui/tools/range';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/draw';
import { assignmentForDestroy, getRgb } from '@/util';
import {
  defaultDrawRangeValues,
  defaultDrawOpacityRangeValues,
  eventNames,
  selectorNames,
} from '@/consts';

/**
 * Draw ui class
 * @class
 * @ignore
 */
class Draw extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'draw',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });

    this._els = {
      lineSelectButton: this.selector('.tie-draw-line-select-button'),
      // 箭头类型选择容器
      arrowSelectButton: this.selector('.tie-draw-arrow-select-button'),
      drawColorPicker: new Colorpicker(this.selector('.tie-draw-color'), {
        defaultColor: '#00a9ff',
        toggleDirection: this.toggleDirection,
        usageStatistics: this.usageStatistics,
      }),
      drawRange: new Range(
        {
          slider: this.selector('.tie-draw-range'),
          input: this.selector('.tie-draw-range-value'),
        },
        defaultDrawRangeValues
      ),
      drawOpacityRange: new Range(
        {
          slider: this.selector('.tie-draw-opacity-range'),
          input: this.selector('.tie-draw-opacity-range-value'),
        },
        defaultDrawOpacityRangeValues
      ),
    };

    this.type = null;
    this.color = this._els.drawColorPicker.color;
    this.width = this._els.drawRange.value;
    this.opacity = this._els.drawOpacityRange.value / 100;
    // 当前箭头类型：'none' | 'single' | 'double'
    this.arrowType = 'none';

    this.colorPickerInputBox = this._els.drawColorPicker.colorpickerElement.querySelector(
      selectorNames.COLOR_PICKER_INPUT_BOX
    );
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeEvent();
    this._els.drawColorPicker.destroy();
    this._els.drawRange.destroy();
    this._els.drawOpacityRange.destroy();

    assignmentForDestroy(this);
  }

  /**
   * Add event for draw
   * @param {Object} actions - actions for crop
   *   @param {Function} actions.setDrawMode - set draw mode
   */
  addEvent(actions) {
    this.eventHandler.changeDrawType = this._changeDrawType.bind(this);
    // 箭头类型切换事件处理器
    this.eventHandler.changeArrowType = this._changeArrowType.bind(this);
    this.eventHandler.startEditingInputBox = this._onStartEditingInputBox.bind(this);
    this.eventHandler.stopEditingInputBox = this._onStopEditingInputBox.bind(this);

    this.actions = actions;
    this._els.lineSelectButton.addEventListener('click', this.eventHandler.changeDrawType);
    // 绑定箭头类型选择容器的点击事件（事件委托）
    if (this._els.arrowSelectButton) {
      this._els.arrowSelectButton.addEventListener('click', this.eventHandler.changeArrowType);
    }
    this._els.drawColorPicker.on('change', this._changeDrawColor.bind(this));
    this._els.drawRange.on('change', this._changeDrawRange.bind(this));
    this._els.drawOpacityRange.on('change', this._changeDrawOpacityRange.bind(this));

    this.colorPickerInputBox.addEventListener(
      eventNames.FOCUS,
      this.eventHandler.startEditingInputBox
    );
    this.colorPickerInputBox.addEventListener(
      eventNames.BLUR,
      this.eventHandler.stopEditingInputBox
    );
  }

  /**
   * Remove event
   * @private
   */
  _removeEvent() {
    this._els.lineSelectButton.removeEventListener('click', this.eventHandler.changeDrawType);
    if (this._els.arrowSelectButton) {
      this._els.arrowSelectButton.removeEventListener('click', this.eventHandler.changeArrowType);
    }
    this._els.drawColorPicker.off();
    this._els.drawRange.off();
    this._els.drawOpacityRange.off();

    this.colorPickerInputBox.removeEventListener(
      eventNames.FOCUS,
      this.eventHandler.startEditingInputBox
    );
    this.colorPickerInputBox.removeEventListener(
      eventNames.BLUR,
      this.eventHandler.stopEditingInputBox
    );
  }

  /**
   * set draw mode - action runner
   */
  setDrawMode() {
    this.actions.setDrawMode(this.type, {
      width: this.width,
      color: getRgb(this.color, this.opacity),
    });
  }

  /**
   * Returns the menu to its default state.
   */
  changeStandbyMode() {
    this.type = null;
    this.actions.stopDrawingMode();
    this.actions.changeSelectableAll(true);
    this._els.lineSelectButton.classList.remove('free');
    this._els.lineSelectButton.classList.remove('line');
  }

  /**
   * Executed when the menu starts.
   */
  changeStartMode() {
    this.type = this.savedType || 'free';
    this._els.lineSelectButton.classList.remove('free', 'line');
    this._els.lineSelectButton.classList.add(this.type);
    this.setDrawMode();
  }

  /**
   * Change draw type event
   * @param {object} event - line select event
   * @private
   */
  _changeDrawType(event) {
    const button = event.target.closest('.tui-image-editor-button');
    if (button) {
      const lineType = this.getButtonType(button, ['free', 'line']);
      this.actions.discardSelection();

      if (this.type === lineType) {
        this.changeStandbyMode();

        return;
      }

      this.changeStandbyMode();
      this.type = lineType;
      this.savedType = lineType;
      this._els.lineSelectButton.classList.add(lineType);
      this.setDrawMode();
      this._fireConfigChanged();
    }
  }

  /**
   * 切换箭头类型并更新 active 状态
   * @param {MouseEvent} event - 点击事件
   * @private
   */
  _changeArrowType(event) {
    const button = event.target.closest('.tui-image-editor-button');
    if (!button) return;

    // 从 class 中解析箭头类型（arrow-none / arrow-single / arrow-double）
    let newType = 'none';
    if (button.classList.contains('arrow-single')) {
      newType = 'single';
    } else if (button.classList.contains('arrow-double')) {
      newType = 'double';
    }

    this.arrowType = newType;

    // 更新 active 样式：清除所有按钮的 active，再激活当前按钮
    const allBtns = this._els.arrowSelectButton.querySelectorAll('.tui-image-editor-button');
    allBtns.forEach((btn) => btn.classList.remove('active'));
    button.classList.add('active');
    if (!this.type) {
      this.changeStartMode();
    }
    this._fireConfigChanged();
  }

  /**
   * Change drawing color
   * @param {string} color - select drawing color
   * @private
   */
  _changeDrawColor(color) {
    this.color = color || 'transparent';
    if (!this.type) {
      this.changeStartMode();
    } else {
      this.setDrawMode();
    }
    this._fireConfigChanged();
  }

  /**
   * Change drawing Range
   * @param {number} value - select drawing range
   * @private
   */
  _changeDrawRange(value) {
    this.width = value;
    if (!this.type) {
      this.changeStartMode();
    } else {
      this.setDrawMode();
    }
    this._fireConfigChanged();
  }

  /**
   * Change drawing opacity
   * @param {number} value - select drawing opacity
   * @private
   */
  _changeDrawOpacityRange(value) {
    this.opacity = value / 100;
    if (!this.type) {
      this.changeStartMode();
    } else {
      this.setDrawMode();
    }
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
   * 获取画笔持久化配置
   * @returns {Object}
   */
  getPersistentConfig() {
    return {
      type: this.type || this.savedType || 'free',
      arrowType: this.arrowType,
      color: this.color,
      width: this.width,
      opacity: this.opacity,
    };
  }

  /**
   * 恢复画笔持久化配置
   * @param {Object} [config] - 配置项
   */
  // eslint-disable-next-line complexity
  setPersistentConfig(config = {}) {
    if (config.color) {
      this.color = config.color;
      this._els.drawColorPicker.color = config.color;
    }
    if (typeof config.width === 'number') {
      this.width = config.width;
      this._els.drawRange.value = config.width;
    }
    if (typeof config.opacity === 'number') {
      this.opacity = config.opacity;
      this._els.drawOpacityRange.value = config.opacity * 100;
    }
    if (config.arrowType) {
      this.arrowType = config.arrowType;
      if (this._els.arrowSelectButton) {
        const allBtns = this._els.arrowSelectButton.querySelectorAll('.tui-image-editor-button');
        allBtns.forEach((btn) => btn.classList.remove('active'));
        const btnClass = config.arrowType === 'none' ? 'arrow-none' : `arrow-${config.arrowType}`;
        const targetBtn = this._els.arrowSelectButton.querySelector(`.${btnClass}`);
        if (targetBtn) {
          targetBtn.classList.add('active');
        }
      }
    }
    if (config.type) {
      this.savedType = config.type;
    }
  }
}

export default Draw;
