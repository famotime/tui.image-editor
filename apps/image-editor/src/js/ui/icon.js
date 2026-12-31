import forEach from 'tui-code-snippet/collection/forEach';
import Colorpicker from '@/ui/tools/colorpicker';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/icon';
import { isSupportFileApi, assignmentForDestroy } from '@/util';
import { defaultIconPath, eventNames, selectorNames } from '@/consts';

/**
 * Icon ui class
 * @class
 * @ignore
 */
class Icon extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'icon',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });

    this.iconType = null;
    this._iconMap = {};

    this._els = {
      registerIconButton: this.selector('.tie-icon-image-file'),
      addIconButton: this.selector('.tie-icon-add-button'),
      iconColorpicker: new Colorpicker(this.selector('.tie-icon-color'), {
        defaultColor: '#ffbb3b',
        toggleDirection: this.toggleDirection,
        usageStatistics: this.usageStatistics,
      }),
    };

    this.colorPickerInputBox = this._els.iconColorpicker.colorpickerElement.querySelector(
      selectorNames.COLOR_PICKER_INPUT_BOX
    );
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeEvent();
    this._els.iconColorpicker.destroy();

    assignmentForDestroy(this);
  }

  /**
   * Add event for icon
   * @param {Object} actions - actions for icon
   *   @param {Function} actions.registerCustomIcon - register icon
   *   @param {Function} actions.addIcon - add icon
   *   @param {Function} actions.changeColor - change icon color
   */
  addEvent(actions) {
    const registerIcon = this._registerIconHandler.bind(this);
    const addIcon = this._addIconHandler.bind(this);
    const startEditingInputBox = this._onStartEditingInputBox.bind(this);
    const stopEditingInputBox = this._onStopEditingInputBox.bind(this);

    this.eventHandler = {
      registerIcon,
      addIcon,
      startEditingInputBox,
      stopEditingInputBox,
    };

    this.actions = actions;
    this._els.iconColorpicker.on('change', this._changeColorHandler.bind(this));
    this._els.registerIconButton.addEventListener('change', registerIcon);
    this._els.addIconButton.addEventListener('click', addIcon);

    this.colorPickerInputBox.addEventListener(eventNames.FOCUS, startEditingInputBox);
    this.colorPickerInputBox.addEventListener(eventNames.BLUR, stopEditingInputBox);
  }

  /**
   * Remove event
   * @private
   */
  _removeEvent() {
    this._els.iconColorpicker.off();
    this._els.registerIconButton.removeEventListener('change', this.eventHandler.registerIcon);
    this._els.addIconButton.removeEventListener('click', this.eventHandler.addIcon);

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
   * Clear icon type
   */
  clearIconType() {
    this._els.addIconButton.classList.remove(this.iconType);
    this.iconType = null;
  }

  /**
   * Register default icon
   */
  registerDefaultIcon() {
    forEach(defaultIconPath, (path, type) => {
      this.actions.registerDefaultIcons(type, path);
    });
  }

  /**
   * Set icon picker color
   * @param {string} iconColor - rgb color string
   */
  setIconPickerColor(iconColor) {
    this._els.iconColorpicker.color = iconColor;
  }

  /**
   * Returns the menu to its default state.
   */
  changeStandbyMode() {
    this.clearIconType();
    this.actions.cancelAddIcon();
  }

  /**
   * 仅保持未锁定图标可选中，防止在图像或其他对象上拖动时误拖动对象
   * @private
   */
  _applyIconModeSelectable() {
    if (this.actions.setIconModeSelectable) {
      this.actions.setIconModeSelectable();
    } else if (this.actions.changeSelectableAll) {
      this.actions.changeSelectableAll(false);
    }
  }

  /**
   * Executed when the menu starts.
   */
  changeStartMode() {
    if (this.actions.endHandMode) {
      this.actions.endHandMode();
    }
    this.actions.stopDrawingMode();
    this.actions.discardSelection();
    this.changeStandbyMode();
    const type = this.savedIconType || 'icon-arrow';
    this.iconType = type;
    this._els.addIconButton.classList.add(type);
    this._applyIconModeSelectable();
    this.actions.addIcon(type, this._els.iconColorpicker.color);
  }

  /**
   * Change icon color
   * @param {string} color - color for change
   * @private
   */
  _changeColorHandler(color) {
    color = color || 'transparent';
    this.actions.changeColor(color);
    if (this.iconType) {
      if (this.actions.endHandMode) {
        this.actions.endHandMode();
      }
      this._applyIconModeSelectable();
      this.actions.addIcon(this.iconType, color);
    }
    this._fireConfigChanged();
  }

  /**
   * Change icon color
   * @param {object} event - add button event object
   * @private
   */
  _addIconHandler(event) {
    const button = event.target.closest('.tui-image-editor-button');

    if (button) {
      const iconType = button.getAttribute('data-icontype');
      const iconColor = this._els.iconColorpicker.color;
      this.actions.discardSelection();
      if (this.actions.endHandMode) {
        this.actions.endHandMode();
      }
      this._els.addIconButton.classList.remove(this.iconType);
      this._els.addIconButton.classList.add(iconType);

      if (this.iconType === iconType) {
        this.changeStandbyMode();
      } else {
        this._applyIconModeSelectable();
        this.actions.addIcon(iconType, iconColor);
        this.iconType = iconType;
        this.savedIconType = iconType;
      }
      this._fireConfigChanged();
    }
  }

  /**
   * register icon
   * @param {object} event - file change event object
   * @private
   */
  _registerIconHandler(event) {
    let imgUrl;

    if (!isSupportFileApi()) {
      alert('This browser does not support file-api');

      return;
    }

    const [file] = event.target.files;

    if (file) {
      imgUrl = URL.createObjectURL(file);
      this.actions.registerCustomIcon(imgUrl, file);
    }
    event.target.value = '';
  }

  /**
   * 触发配置变更事件
   * @private
   */
  _fireConfigChanged() {
    this.fire('toolConfigChanged', this.getPersistentConfig());
  }

  /**
   * 获取图标持久化配置
   * @returns {Object}
   */
  getPersistentConfig() {
    return {
      color: this._els.iconColorpicker.color,
      iconType: this.iconType || this.savedIconType || 'icon-arrow',
    };
  }

  /**
   * 恢复图标持久化配置
   * @param {Object} [config] - 配置项
   */
  setPersistentConfig(config = {}) {
    if (config.color) {
      this.setIconPickerColor(config.color);
    }
    if (config.iconType) {
      this.savedIconType = config.iconType;
    }
  }
}

export default Icon;
