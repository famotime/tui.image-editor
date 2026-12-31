import Range from '@/ui/tools/range';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/rotate';
import { toInteger, assignmentForDestroy } from '@/util';
import { defaultRotateRangeValues } from '@/consts';

const CLOCKWISE = 30;
const COUNTERCLOCKWISE = -30;

/**
 * Rotate ui class
 * @class
 * @ignore
 */
class Rotate extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'rotate',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });
    this._value = 0;

    this._els = {
      rotateButton: this.selector('.tie-rotate-button'),
      scopeBadge: this.selector('.tie-rotate-scope-badge'),
      rotateRange: new Range(
        {
          slider: this.selector('.tie-rotate-range'),
          input: this.selector('.tie-rotate-range-value'),
        },
        defaultRotateRangeValues
      ),
    };
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeEvent();
    this._els.rotateRange.destroy();

    assignmentForDestroy(this);
  }

  /**
   * Executed when the menu starts.
   */
  changeStartMode() {
    this.actions.modeChange('rotate');
    this._updateScopeBadge();
    if (this.actions.getCurrentAngle) {
      const angle = this.actions.getCurrentAngle();
      this.setRangeBarAngle('setAngle', angle);
    }
  }

  /**
   * Update scope indicator badge to show whether rotating a layer or the artboard
   * @private
   */
  _updateScopeBadge() {
    if (!this._els.scopeBadge) {
      return;
    }
    const target =
      this.actions && this.actions.getRotateTarget ? this.actions.getRotateTarget() : null;
    const label = target
      ? target.layerName || this._locale.localize('Layer')
      : this._locale.localize('Canvas');
    this._els.scopeBadge.textContent = `${this._locale.localize('Current')}: ${label}`;
    this._els.scopeBadge.setAttribute('data-scope', target ? 'layer' : 'canvas');
  }

  setRangeBarAngle(type, angle) {
    let resultAngle = angle;

    if (type === 'rotate') {
      resultAngle = parseInt(this._els.rotateRange.value, 10) + angle;
    }

    this._setRangeBarRatio(resultAngle);
  }

  _setRangeBarRatio(angle) {
    this._els.rotateRange.value = angle;
  }

  /**
   * Add event for rotate
   * @param {Object} actions - actions for crop
   *   @param {Function} actions.rotate - rotate action
   *   @param {Function} actions.setAngle - set angle action
   */
  addEvent(actions) {
    this.eventHandler.rotationAngleChanged = this._changeRotateForButton.bind(this);

    // {rotate, setAngle}
    this.actions = actions;
    this._els.rotateButton.addEventListener('click', this.eventHandler.rotationAngleChanged);
    this._els.rotateRange.on('change', this._changeRotateForRange.bind(this));
  }

  /**
   * Remove event
   * @private
   */
  _removeEvent() {
    this._els.rotateButton.removeEventListener('click', this.eventHandler.rotationAngleChanged);
    this._els.rotateRange.off();
  }

  /**
   * Change rotate for range
   * @param {number} value - angle value
   * @param {boolean} isLast - Is last change
   * @private
   */
  _changeRotateForRange(value, isLast) {
    const angle = toInteger(value);
    this.actions.setAngle(angle, !isLast);
    this._value = angle;
  }

  /**
   * Change rotate for button
   * @param {object} event - add button event object
   * @private
   */
  _changeRotateForButton(event) {
    const button = event.target.closest('.tui-image-editor-button');
    const angle = this._els.rotateRange.value;

    if (button) {
      const rotateType = this.getButtonType(button, ['counterclockwise', 'clockwise', 'reset']);
      // 处理旋转重置动作
      if (rotateType === 'reset') {
        this.actions.setAngle(0);
      } else if (rotateType) {
        const rotateAngle = {
          clockwise: CLOCKWISE,
          counterclockwise: COUNTERCLOCKWISE,
        }[rotateType];
        const rawNext = parseInt(angle, 10) + rotateAngle;
        if (rawNext >= -360 && rawNext <= 360) {
          this.actions.rotate(rotateAngle);
        } else {
          const wrapped = ((rawNext % 360) + 360) % 360;
          this.actions.setAngle(wrapped > 180 ? wrapped - 360 : wrapped);
        }
      }
    }
  }
}

export default Rotate;
