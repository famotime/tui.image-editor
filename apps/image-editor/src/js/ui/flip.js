import forEach from 'tui-code-snippet/collection/forEach';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/flip';
import { assignmentForDestroy } from '@/util';

/**
 * Flip ui class
 * @class
 * @ignore
 */
class Flip extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'flip',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });
    this.flipStatus = false;

    this._els = {
      flipButton: this.selector('.tie-flip-button'),
      scopeBadge: this.selector('.tie-flip-scope-badge'),
    };
  }

  /**
   * Executed when the menu starts.
   */
  changeStartMode() {
    this._updateScopeBadge();
    this.syncFlipStatus();
  }

  /**
   * Sync flip button active states with current target (layer or artboard)
   * @param {Object} [flipStatus] - Optional explicit flip status
   */
  syncFlipStatus(flipStatus) {
    const status =
      flipStatus ||
      (this._actions && this._actions.getFlipSetting ? this._actions.getFlipSetting() : null);
    if (!status || !this._els || !this._els.flipButton) {
      return;
    }
    const flipClassList = this._els.flipButton.classList;
    this.flipStatus = false;
    flipClassList.remove('resetFlip');
    forEach(['flipX', 'flipY'], (type) => {
      flipClassList.remove(type);
      if (status[type]) {
        flipClassList.add(type);
        flipClassList.add('resetFlip');
        this.flipStatus = true;
      }
    });
  }

  /**
   * Update scope indicator badge to show whether flipping a layer or the artboard
   * @private
   */
  _updateScopeBadge() {
    if (!this._els.scopeBadge) {
      return;
    }
    const target =
      this._actions && this._actions.getFlipTarget ? this._actions.getFlipTarget() : null;
    const label = target
      ? target.layerName || this._locale.localize('Layer')
      : this._locale.localize('Canvas');
    this._els.scopeBadge.textContent = `${this._locale.localize('Current')}: ${label}`;
    this._els.scopeBadge.setAttribute('data-scope', target ? 'layer' : 'canvas');
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeEvent();

    assignmentForDestroy(this);
  }

  /**
   * Add event for flip
   * @param {Object} actions - actions for flip
   *   @param {Function} actions.flip - flip action
   */
  addEvent(actions) {
    this.eventHandler.changeFlip = this._changeFlip.bind(this);
    this._actions = actions;
    this._els.flipButton.addEventListener('click', this.eventHandler.changeFlip);
  }

  /**
   * Remove event
   * @private
   */
  _removeEvent() {
    this._els.flipButton.removeEventListener('click', this.eventHandler.changeFlip);
  }

  /**
   * change Flip status
   * @param {object} event - change event
   * @private
   */
  _changeFlip(event) {
    const button = event.target.closest('.tui-image-editor-button');
    if (button) {
      const flipType = this.getButtonType(button, ['flipX', 'flipY', 'resetFlip']);
      if (!this.flipStatus && flipType === 'resetFlip') {
        return;
      }

      this._actions.flip(flipType).then((flipStatus) => {
        const flipClassList = this._els.flipButton.classList;
        this.flipStatus = false;

        flipClassList.remove('resetFlip');
        forEach(['flipX', 'flipY'], (type) => {
          flipClassList.remove(type);
          if (flipStatus[type]) {
            flipClassList.add(type);
            flipClassList.add('resetFlip');
            this.flipStatus = true;
          }
        });
      });
    }
  }
}

export default Flip;
