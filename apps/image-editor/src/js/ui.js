import CustomEvents from 'tui-code-snippet/customEvents/customEvents';
import extend from 'tui-code-snippet/object/extend';
import forEach from 'tui-code-snippet/collection/forEach';
import { getSelector, assignmentForDestroy, cls, getHistoryTitle, isSilentCommand } from '@/util';
import { ZOOM_HELP_MENUS, eventNames, HELP_MENUS } from '@/consts';
import mainContainer from '@/ui/template/mainContainer';
import controls from '@/ui/template/controls';

import Theme from '@/ui/theme/theme';
import Shape from '@/ui/shape';
import Crop from '@/ui/crop';
import Resize from '@/ui/resize';
import Compress from '@/ui/compress';
import Flip from '@/ui/flip';
import Rotate from '@/ui/rotate';
import Text from '@/ui/text';
import Mask from '@/ui/mask';
import Icon from '@/ui/icon';
import Draw from '@/ui/draw';
import Filter from '@/ui/filter';
import Annotation from '@/ui/annotation';
import Mosaic from '@/ui/mosaic';
import Lasso from '@/ui/lasso';
import Eraser from '@/ui/eraser';
import History from '@/ui/history';
import Layer from '@/ui/layer';
import Locale from '@/ui/locale/locale';
import { makeHelpMenuWithPartitions, HELP_MENU_TITLE_KEYS } from '@/ui/helpMenu';
import { layerIcons } from '@/ui/icons/layerIcons';
import PersistenceManager from '@/ui/persistenceManager';
import {
  DEFAULT_MENUS,
  getEnabledMenus,
  isMenuEnabled,
  isPanelEnabled,
} from '@/featureFlags/featureFlags';

const SUB_UI_COMPONENT = {
  Shape,
  Crop,
  Resize,
  Compress,
  Flip,
  Rotate,
  Text,
  Mask,
  Icon,
  Draw,
  Filter,
  Annotation,
  Mosaic,
  Lasso,
  Eraser,
};

const BI_EXPRESSION_MINSIZE_WHEN_TOP_POSITION = '1300';
const HISTORY_MENU = 'history';
const HISTORY_PANEL_CLASS_NAME = 'tie-panel-history';

const CLASS_NAME_ON = 'on';
const ZOOM_BUTTON_TYPE = {
  ZOOM_IN: 'zoomIn',
  HAND: 'hand',
};

// 工具分组定义：构图与选区、绘制与修饰、矢量与标注、效果与蒙版
const TOOL_GROUPS = [
  ['crop', 'resize', 'compress', 'rotate', 'flip', 'lasso'],
  ['draw', 'eraser', 'mosaic'],
  ['text', 'shape', 'icon', 'annotation'],
  ['mask', 'filter'],
];

/**
 * 获取工具所属分类索引
 * @param {string} toolName - 工具名称
 * @returns {number} 分组索引，未找到返回 -1
 */
function getToolGroupIndex(toolName) {
  for (let i = 0; i < TOOL_GROUPS.length; i += 1) {
    if (TOOL_GROUPS[i].indexOf(toolName) > -1) {
      return i;
    }
  }

  return -1;
}

/**
 * 获取当前激活工具的展示信息（标题和图标HTML）
 * @param {string} [menuName] - 工具菜单名称
 * @param {Object} locale - 本地化语言包实例
 * @param {Object} buttonElements - 工具按钮元素映射
 * @returns {Object} 包含 title 与 iconHtml 的展示对象
 */
function getActiveToolDisplayInfo(menuName, locale, buttonElements) {
  if (!menuName) {
    return {
      title: locale.localize('Tool'),
      iconHtml: '',
    };
  }

  const capitalized = menuName.charAt(0).toUpperCase() + menuName.slice(1);
  const btn = buttonElements[menuName];

  return {
    title: locale.localize(capitalized),
    iconHtml: btn ? btn.innerHTML : '',
  };
}

/**
 * 从鼠标或触摸事件中提取坐标
 * @param {MouseEvent|TouchEvent} event - 交互事件
 * @returns {{x: number, y: number}} 坐标对象
 */
function getPointerPos(event) {
  if (event.touches && event.touches[0]) {
    return {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  }

  return {
    x: event.clientX,
    y: event.clientY,
  };
}

/**
 * Ui class
 * @class
 * @param {string|HTMLElement} element - Wrapper's element or selector
 * @param {Object} [options] - Ui setting options
 *   @param {number} options.loadImage - Init default load image
 *   @param {number} options.initMenu - Init start menu
 *   @param {Boolean} [options.menuBarPosition=bottom] - Let
 *   @param {Boolean} [options.applyCropSelectionStyle=false] - Let
 *   @param {Boolean} [options.usageStatistics=false] - Use statistics or not
 *   @param {Object} [options.uiSize] - ui size of editor
 *     @param {string} options.uiSize.width - width of ui
 *     @param {string} options.uiSize.height - height of ui
 * @param {Object} actions - ui action instance
 */
class Ui {
  constructor(element, options, actions) {
    this.options = this._initializeOption(options);
    const persistenceOpt =
      typeof this.options.persistence === 'boolean'
        ? { enable: this.options.persistence }
        : extend({ enable: true, storageKey: 'tui_image_editor_state' }, this.options.persistence);
    this._persistenceManager = new PersistenceManager(persistenceOpt);

    const toolbarState = this._persistenceManager.getToolbarState();
    if (toolbarState && toolbarState.menuBarPosition && (!options || !options.menuBarPosition)) {
      this.options.menuBarPosition = toolbarState.menuBarPosition;
    }

    this._actions = actions;
    this.submenu = false;
    this.imageSize = {};
    this.uiSize = {};
    this._locale = new Locale(this.options.locale);
    this.theme = new Theme(this.options.theme);
    this.eventHandler = {};
    this._submenuChangeTransection = false;
    this._selectedElement = null;
    this._mainElement = null;
    this._editorElementWrap = null;
    this._editorElement = null;
    this._menuBarElement = null;
    this._subMenuElement = null;
    this._makeUiElement(element);
    this._setUiSize();
    this._initMenuEvent = false;

    this._makeSubMenu();

    this._attachHistoryEvent();
    this._attachZoomEvent();
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._removeUiEvent();
    this._destroyAllMenu();
    this._selectedElement.innerHTML = '';
    if (this._persistenceManager) {
      this._persistenceManager.destroy();
    }

    assignmentForDestroy(this);
  }

  /**
   * Set Default Selection for includeUI
   * @param {Object} option - imageEditor options
   * @returns {Object} - extends selectionStyle option
   * @ignore
   */
  setUiDefaultSelectionStyle(option) {
    return extend(
      {
        applyCropSelectionStyle: true,
        applyGroupSelectionStyle: true,
        selectionStyle: {
          cornerStyle: 'circle',
          cornerSize: 16,
          cornerColor: '#fff',
          cornerStrokeColor: '#fff',
          transparentCorners: false,
          lineWidth: 2,
          borderColor: '#fff',
        },
      },
      option
    );
  }

  /**
   * Change editor size
   * @param {Object} resizeInfo - ui & image size info
   *   @param {Object} [resizeInfo.uiSize] - image size dimension
   *     @param {string} resizeInfo.uiSize.width - ui width
   *     @param {string} resizeInfo.uiSize.height - ui height
   *   @param {Object} [resizeInfo.imageSize] - image size dimension
   *     @param {Number} resizeInfo.imageSize.oldWidth - old width
   *     @param {Number} resizeInfo.imageSize.oldHeight - old height
   *     @param {Number} resizeInfo.imageSize.newWidth - new width
   *     @param {Number} resizeInfo.imageSize.newHeight - new height
   * @example
   * // Change the image size and ui size, and change the affected ui state together.
   * imageEditor.ui.resizeEditor({
   *     imageSize: {oldWidth: 100, oldHeight: 100, newWidth: 700, newHeight: 700},
   *     uiSize: {width: 1000, height: 1000}
   * });
   * @example
   * // Apply the ui state while preserving the previous attribute (for example, if responsive Ui)
   * imageEditor.ui.resizeEditor();
   */
  // eslint-disable-next-line complexity
  resizeEditor({ uiSize, imageSize = this.imageSize } = {}) {
    if (imageSize !== this.imageSize) {
      this.imageSize = imageSize;
    }
    if (uiSize) {
      this._setUiSize(uiSize);
    }

    if (this._actions && this._actions.main && this._actions.main.adjustCanvasDimension) {
      this._actions.main.adjustCanvasDimension();
    }

    const { width, height } = this._getCanvasMaxDimension();
    const editorElementStyle = this._editorElement.style;
    const { menuBarPosition } = this.options;

    editorElementStyle.height = `${height}px`;
    editorElementStyle.width = `${width}px`;

    this._setEditorPosition(menuBarPosition);

    this._editorElementWrap.style.bottom = `0px`;
    this._editorElementWrap.style.top = `0px`;
    this._editorElementWrap.style.left = `0px`;
    this._editorElementWrap.style.width = `100%`;

    const selectElementClassList = this._selectedElement.classList;

    if (
      menuBarPosition === 'top' &&
      this._selectedElement.offsetWidth < BI_EXPRESSION_MINSIZE_WHEN_TOP_POSITION
    ) {
      selectElementClassList.add('tui-image-editor-top-optimization');
    } else {
      selectElementClassList.remove('tui-image-editor-top-optimization');
    }

    this._clampPalettes();
    this._updateToolbarOverflow();
  }

  /**
   * Toggle zoom button status
   * @param {string} type - type of zoom button
   */
  toggleZoomButtonStatus(type) {
    const targetBtn = this._buttonElements[type];
    if (!targetBtn) {
      return;
    }
    const targetClassList = targetBtn.classList;

    targetClassList.toggle(CLASS_NAME_ON);

    if (type === ZOOM_BUTTON_TYPE.ZOOM_IN) {
      if (this._buttonElements[ZOOM_BUTTON_TYPE.HAND]) {
        this._buttonElements[ZOOM_BUTTON_TYPE.HAND].classList.remove(CLASS_NAME_ON);
      }
    } else if (this._buttonElements[ZOOM_BUTTON_TYPE.ZOOM_IN]) {
      this._buttonElements[ZOOM_BUTTON_TYPE.ZOOM_IN].classList.remove(CLASS_NAME_ON);
    }
  }

  /**
   * Turn off zoom-in button status
   */
  offZoomInButtonStatus() {
    const zoomInBtn = this._buttonElements[ZOOM_BUTTON_TYPE.ZOOM_IN];
    if (!zoomInBtn) {
      return;
    }
    const zoomInClassList = zoomInBtn.classList;

    zoomInClassList.remove(CLASS_NAME_ON);
  }

  /**
   * Change hand button status
   * @param {boolean} enabled - status to change
   */
  changeHandButtonStatus(enabled) {
    const handBtn = this._buttonElements[ZOOM_BUTTON_TYPE.HAND];
    if (!handBtn) {
      return;
    }
    const handClassList = handBtn.classList;

    handClassList[enabled ? 'add' : 'remove'](CLASS_NAME_ON);
  }

  /**
   * Change help button status
   * @param {string} buttonType - target button type
   * @param {Boolean} enableStatus - enabled status
   * @ignore
   */
  changeHelpButtonEnabled(buttonType, enableStatus) {
    const btnEl = this._buttonElements[buttonType];
    if (!btnEl || !btnEl.classList) {
      return;
    }
    const buttonClassList = btnEl.classList;

    buttonClassList[enableStatus ? 'add' : 'remove']('enabled');
    this._syncDropdownItemStatus(buttonType);
  }

  /**
   * Change view original button active status
   * @param {boolean} active - active status
   */
  changeViewOriginalStatus(active) {
    const buttonElement = this._buttonElements.viewOriginal;

    if (buttonElement) {
      buttonElement.classList[active ? 'add' : 'remove']('active');
      this._syncDropdownItemStatus('viewOriginal');
    }
  }

  /**
   * Change delete button status
   * @param {Object} [options] - Ui setting options
   *   @param {object} [options.loadImage] - Init default load image
   *   @param {string} [options.initMenu] - Init start menu
   *   @param {string} [options.menuBarPosition=bottom] - Let
   *   @param {boolean} [options.applyCropSelectionStyle=false] - Let
   *   @param {boolean} [options.usageStatistics=false] - Send statistics ping or not
   * @returns {Object} initialize option
   * @private
   */
  _initializeOption(options) {
    const merged = extend(
      {
        loadImage: {
          path: '',
          name: '',
        },
        locale: {},
        menuIconPath: '',
        menu: [
          'resize',
          'compress',
          'crop',
          'flip',
          'rotate',
          'draw',
          'eraser',
          'lasso',
          'shape',
          'icon',
          'text',
          'mask',
          'filter',
          'mosaic',
          'annotation',
        ],
        initMenu: '',
        uiSize: {
          width: '100%',
          height: '100%',
        },
        menuBarPosition: 'bottom',
        persistence: {
          enable: true,
          storageKey: 'tui_image_editor_state',
        },
      },
      options
    );
    merged.menu = getEnabledMenus(merged.menu || DEFAULT_MENUS);
    if (merged.initMenu && !isMenuEnabled(merged.initMenu)) {
      merged.initMenu = '';
    }

    return merged;
  }

  /**
   * Set ui container size
   * @param {Object} uiSize - ui dimension
   *   @param {string} uiSize.width - css width property
   *   @param {string} uiSize.height - css height property
   * @private
   */
  _setUiSize(uiSize = this.options.uiSize) {
    const elementDimension = this._selectedElement.style;
    elementDimension.width = uiSize.width;
    elementDimension.height = uiSize.height;
  }

  /**
   * Make submenu dom element
   * @private
   */
  _makeSubMenu() {
    let lastGroupIndex = -1;
    forEach(this.options.menu, (menuName) => {
      const SubComponentClass =
        SUB_UI_COMPONENT[menuName.replace(/^[a-z]/, ($0) => $0.toUpperCase())];

      const currentGroupIndex = getToolGroupIndex(menuName);
      if (
        lastGroupIndex !== -1 &&
        currentGroupIndex !== -1 &&
        currentGroupIndex !== lastGroupIndex
      ) {
        this._makePalettePartitionElement();
      }
      if (currentGroupIndex !== -1) {
        lastGroupIndex = currentGroupIndex;
      }

      // make menu element
      this._makeMenuElement(menuName);

      // menu btn element
      this._buttonElements[menuName] = this._menuBarElement.querySelector(`.tie-btn-${menuName}`);

      // submenu ui instance
      this[menuName] = new SubComponentClass(this._subMenuElement, {
        locale: this._locale,
        makeSvgIcon: this.theme.makeMenSvgIconSet.bind(this.theme),
        menuBarPosition: this.options.menuBarPosition,
        usageStatistics: this.options.usageStatistics,
      });

      const savedToolConfig = this._persistenceManager.getToolConfig(menuName);
      if (savedToolConfig && this[menuName].setPersistentConfig) {
        this[menuName].setPersistentConfig(savedToolConfig);
      }
    });
  }

  /**
   * Make palette partition element between tool categories
   * @private
   */
  _makePalettePartitionElement() {
    const partitionElement = document.createElement('li');
    const partitionInnerElement = document.createElement('div');
    partitionElement.className = 'tui-image-editor-palette-partition';
    partitionInnerElement.className = 'tui-image-editor-palette-icpartition';
    partitionElement.appendChild(partitionInnerElement);

    this._menuBarElement.appendChild(partitionElement);
  }

  /**
   * Attach history event
   * @private
   */
  _attachHistoryEvent() {
    this.on(eventNames.EXECUTE_COMMAND, this._addHistory.bind(this));
    this.on(eventNames.AFTER_UNDO, this._selectPrevHistory.bind(this));
    this.on(eventNames.AFTER_REDO, this._selectNextHistory.bind(this));
  }

  /**
   * Attach zoom event
   * @private
   */
  _attachZoomEvent() {
    this.on(eventNames.HAND_STARTED, () => {
      this.offZoomInButtonStatus();
      this.changeHandButtonStatus(true);
    });
    this.on(eventNames.HAND_STOPPED, () => this.changeHandButtonStatus(false));
    this.on(eventNames.ZOOM_CHANGED, (opt) => {
      if (opt && !opt.fromWheel && this.submenu !== 'resize') {
        this.resizeEditor();
      }
      if (opt && opt.zoomLevel) {
        this._showZoomRatio(opt.zoomLevel);
      }
    });
  }

  /**
   * Show zoom ratio
   * @param {number} zoomLevel - zoom level
   * @private
   */
  _showZoomRatio(zoomLevel) {
    const zoomResetTextEl =
      this._buttonElements.zoomReset &&
      this._buttonElements.zoomReset.querySelector('.tie-zoom-reset-btn-text');
    if (zoomResetTextEl) {
      zoomResetTextEl.textContent = `${Math.round(zoomLevel * 100)}%`;
    }

    const zoomInfoEl =
      this._selectedElement &&
      this._selectedElement.querySelector('.tui-image-editor-options-info .canvas-zoom-info');
    if (zoomInfoEl) {
      zoomInfoEl.textContent = `${Math.round(zoomLevel * 100)}%`;
    }

    if (!this._zoomRatioElement) {
      this._zoomRatioElement = document.createElement('div');
      this._zoomRatioElement.className = 'tui-image-editor-zoom-ratio';
      Object.assign(this._zoomRatioElement.style, {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        padding: '10px 20px',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        color: '#fff',
        borderRadius: '20px',
        fontSize: '24px',
        zIndex: '1000',
        pointerEvents: 'none',
        opacity: '0',
        transition: 'opacity 0.2s ease-in-out',
      });
      this._editorElementWrap.appendChild(this._zoomRatioElement);
    }

    this._zoomRatioElement.textContent = `${Math.round(zoomLevel * 100)}%`;
    this._zoomRatioElement.style.opacity = '1';

    if (this._zoomRatioTimer) {
      clearTimeout(this._zoomRatioTimer);
    }
    this._zoomRatioTimer = setTimeout(() => {
      this._zoomRatioElement.style.opacity = '0';
    }, 1000);
  }

  /**
   * Make primary ui dom element
   * @param {string|HTMLElement} element - Wrapper's element or selector
   * @private
   */
  _makeUiElement(element) {
    let selectedElement;

    if (element.nodeType) {
      selectedElement = element;
    } else {
      selectedElement = document.querySelector(element);
    }
    const selector = getSelector(selectedElement);

    selectedElement.classList.add('tui-image-editor-container');
    selectedElement.innerHTML =
      controls({
        locale: this._locale,
        biImage: this.theme.getStyle('common.bi'),
        loadButtonStyle: this.theme.getStyle('loadButton'),
        downloadButtonStyle: this.theme.getStyle('downloadButton'),
        menuBarPosition: this.options.menuBarPosition,
        submenuStyle: this.theme.getStyle('submenu'),
      }) +
      mainContainer({
        locale: this._locale,
        biImage: this.theme.getStyle('common.bi'),
        commonStyle: this.theme.getStyle('common'),
        headerStyle: this.theme.getStyle('header'),
        loadButtonStyle: this.theme.getStyle('loadButton'),
        downloadButtonStyle: this.theme.getStyle('downloadButton'),
        submenuStyle: this.theme.getStyle('submenu'),
      });

    this._selectedElement = selectedElement;
    this._selectedElement.classList.add(this.options.menuBarPosition);

    this._mainElement = selector('.tui-image-editor-main');
    this._editorElementWrap = selector('.tui-image-editor-wrap');
    this._editorElement = selector('.tui-image-editor');
    this._helpMenuBarElement = selector('.tui-image-editor-help-menu');
    this._menuBarElement = selector('.tui-image-editor-menu');
    this._subMenuElement = selector('.tui-image-editor-submenu');
    this._buttonElements = {};

    this._addHelpMenus();

    this._buttonElements.download = this._selectedElement.querySelectorAll(
      '.tui-image-editor-download-btn'
    );
    this._buttonElements.load = this._selectedElement.querySelectorAll(
      '.tui-image-editor-load-btn'
    );
    this._buttonElements.addImage = this._selectedElement.querySelectorAll(
      '.tui-image-editor-add-image-btn'
    );

    this._historyMenu = this._buttonElements[HISTORY_MENU]
      ? new History(this._buttonElements[HISTORY_MENU], {
          locale: this._locale,
          makeSvgIcon: this.theme.makeMenSvgIconSet.bind(this.theme),
        })
      : null;

    const leftPalette = this._selectedElement.querySelector('.tui-image-editor-left-palette');
    if (leftPalette && this.options.menu.length === 0) {
      leftPalette.style.display = 'none';
    }

    const rightPalette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    const layerEnabled = isPanelEnabled('layer');
    if (!layerEnabled && rightPalette && rightPalette.parentNode) {
      rightPalette.parentNode.removeChild(rightPalette);
    } else if (layerEnabled && rightPalette && this._actions.layer) {
      this.layer = new Layer(
        rightPalette,
        {
          locale: this._locale,
          theme: this.theme,
        },
        this._actions.layer
      );
    }

    this._activateZoomMenus();
    this._attachPaletteToggleEvent();
    this._attachPaletteDragEvent();
    if (layerEnabled) {
      this._attachLayerPaletteToggleEvent();
      this._attachLayerPaletteDragEvent();
    }
    this._attachCanvasDropAndPasteEvents();
    this._attachHistoryOutsideClick();
    this._attachSubmenuWheelEvent();
    this._makeSubmenuMoreElement();
    this._initToolbarOverflow();
    this._restorePalettes();
  }

  /**
   * Restore toolbar and layer palette positions and collapsed states from persistence
   * @private
   */
  // eslint-disable-next-line complexity
  _restorePalettes() {
    const leftPalette = this._selectedElement.querySelector('.tui-image-editor-left-palette');
    const toolbarState = this._persistenceManager.getToolbarState();
    if (toolbarState && leftPalette) {
      if (toolbarState.position && typeof toolbarState.position.left === 'number') {
        leftPalette.style.setProperty('left', `${toolbarState.position.left}px`, 'important');
        leftPalette.style.setProperty('top', `${toolbarState.position.top}px`, 'important');
        leftPalette.style.setProperty('right', 'auto', 'important');
        leftPalette.style.setProperty('bottom', 'auto', 'important');
      }
      if (toolbarState.collapsed) {
        this._setPaletteCollapsed(true);
      }
    }

    const rightPalette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    const layerState = this._persistenceManager.getLayerState();
    if (layerState && rightPalette) {
      if (layerState.position && typeof layerState.position.left === 'number') {
        rightPalette.style.setProperty('left', `${layerState.position.left}px`, 'important');
        rightPalette.style.setProperty('top', `${layerState.position.top}px`, 'important');
        rightPalette.style.setProperty('right', 'auto', 'important');
        rightPalette.style.setProperty('bottom', 'auto', 'important');
      }
      if (layerState.collapsed) {
        this._setLayerPaletteCollapsed(true);
      }
    }
  }

  /**
   * Set left palette collapsed state and update toggle button UI
   * @param {boolean} collapsed - Collapsed or not
   * @private
   */
  // eslint-disable-next-line complexity
  _setPaletteCollapsed(collapsed) {
    const toggleBtn = this._selectedElement.querySelector('.tui-image-editor-palette-toggle-btn');
    if (collapsed) {
      this._selectedElement.classList.add(
        'palette-collapsed',
        'tui-image-editor-palette-collapsed'
      );
    } else {
      this._selectedElement.classList.remove(
        'palette-collapsed',
        'tui-image-editor-palette-collapsed'
      );
    }
    if (toggleBtn) {
      const collapseText = (this._locale && this._locale.localize('Collapse')) || '折叠';
      const expandText = (this._locale && this._locale.localize('Expand')) || '展开工具';
      toggleBtn.innerHTML = collapsed ? layerIcons.chevronDown : layerIcons.chevronUp;
      toggleBtn.setAttribute('tooltip-content', collapsed ? expandText : collapseText);
    }
  }

  /**
   * Set right layer palette collapsed state and update toggle button UI
   * @param {boolean} collapsed - Collapsed or not
   * @private
   */
  // eslint-disable-next-line complexity
  _setLayerPaletteCollapsed(collapsed) {
    const rightPalette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    if (!rightPalette) {
      return;
    }
    const toggleBtn = rightPalette.querySelector('.tui-image-editor-palette-toggle-btn');
    if (collapsed) {
      rightPalette.classList.add('palette-collapsed');
    } else {
      rightPalette.classList.remove('palette-collapsed');
    }
    if (toggleBtn) {
      const collapseText = (this._locale && this._locale.localize('Collapse')) || '折叠';
      const expandText = (this._locale && this._locale.localize('Expand')) || '展开图层';
      toggleBtn.innerHTML = collapsed ? layerIcons.chevronDown : layerIcons.chevronUp;
      toggleBtn.setAttribute('tooltip-content', collapsed ? expandText : collapseText);
    }
  }

  /**
   * Clamp floating palettes within workspace boundaries
   * @private
   */
  // eslint-disable-next-line complexity
  _clampPalettes() {
    if (!this._selectedElement) {
      return;
    }
    const workspace =
      this._selectedElement.querySelector('.tui-image-editor-workspace') || this._selectedElement;
    if (!workspace || !workspace.clientWidth || !workspace.clientHeight) {
      return;
    }

    const leftPalette = this._selectedElement.querySelector('.tui-image-editor-left-palette');
    if (leftPalette && leftPalette.style.left) {
      const currentLeft = parseInt(leftPalette.style.left, 10);
      const currentTop = parseInt(leftPalette.style.top, 10);
      if (!isNaN(currentLeft) && !isNaN(currentTop)) {
        const maxLeft = Math.max(0, workspace.clientWidth - leftPalette.offsetWidth);
        const maxTop = Math.max(0, workspace.clientHeight - leftPalette.offsetHeight);
        const clampedLeft = Math.max(0, Math.min(maxLeft, currentLeft));
        const clampedTop = Math.max(0, Math.min(maxTop, currentTop));
        if (clampedLeft !== currentLeft || clampedTop !== currentTop) {
          leftPalette.style.setProperty('left', `${clampedLeft}px`, 'important');
          leftPalette.style.setProperty('top', `${clampedTop}px`, 'important');
        }
      }
    }

    const rightPalette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    if (rightPalette && rightPalette.style.left) {
      const currentLeft = parseInt(rightPalette.style.left, 10);
      const currentTop = parseInt(rightPalette.style.top, 10);
      if (!isNaN(currentLeft) && !isNaN(currentTop)) {
        const maxLeft = Math.max(0, workspace.clientWidth - rightPalette.offsetWidth);
        const maxTop = Math.max(0, workspace.clientHeight - rightPalette.offsetHeight);
        const clampedLeft = Math.max(0, Math.min(maxLeft, currentLeft));
        const clampedTop = Math.max(0, Math.min(maxTop, currentTop));
        if (clampedLeft !== currentLeft || clampedTop !== currentTop) {
          rightPalette.style.setProperty('left', `${clampedLeft}px`, 'important');
          rightPalette.style.setProperty('top', `${clampedTop}px`, 'important');
        }
      }
    }
  }

  /**
   * Attach palette toggle event for folding/expanding floating toolbar (upward retract)
   * @private
   */
  _attachPaletteToggleEvent() {
    const toggleBtn = this._selectedElement.querySelector('.tui-image-editor-palette-toggle-btn');
    if (!toggleBtn) {
      return;
    }

    // eslint-disable-next-line complexity
    this._onTogglePalette = (event) => {
      if (event) {
        event.stopPropagation();
      }
      this._selectedElement.classList.toggle('palette-collapsed');
      this._selectedElement.classList.toggle('tui-image-editor-palette-collapsed');
      const isCollapsed = this._selectedElement.classList.contains('palette-collapsed');
      const collapseText = (this._locale && this._locale.localize('Collapse')) || '折叠';
      const expandText = (this._locale && this._locale.localize('Expand')) || '展开工具';

      toggleBtn.innerHTML = isCollapsed ? layerIcons.chevronDown : layerIcons.chevronUp;
      const activeTooltipText = isCollapsed ? expandText : collapseText;
      toggleBtn.removeAttribute('title');
      toggleBtn.setAttribute('tooltip-content', activeTooltipText);
      this._persistenceManager.saveToolbarCollapsed(isCollapsed);
      this.resizeEditor();
    };
    toggleBtn.addEventListener('click', this._onTogglePalette);
  }

  /**
   * Attach drag event to floating toolbar palette
   * @private
   */
  // eslint-disable-next-line complexity
  _attachPaletteDragEvent() {
    const palette = this._selectedElement.querySelector('.tui-image-editor-left-palette');
    if (!palette) {
      return;
    }
    const header = palette.querySelector('.tui-image-editor-palette-header');
    if (!header) {
      return;
    }

    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;
    let isDragging = false;

    // eslint-disable-next-line complexity
    const onPointerMove = (e) => {
      if (!isDragging) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
      const pos = getPointerPos(e);
      if (typeof pos.x !== 'number' || typeof pos.y !== 'number') {
        return;
      }

      const dx = pos.x - startX;
      const dy = pos.y - startY;

      const workspace = palette.closest('.tui-image-editor-workspace') || this._selectedElement;
      const maxLeft =
        workspace && workspace.clientWidth
          ? Math.max(0, workspace.clientWidth - palette.offsetWidth)
          : 99999;
      const maxTop =
        workspace && workspace.clientHeight
          ? Math.max(0, workspace.clientHeight - palette.offsetHeight)
          : 99999;

      const newLeft = Math.max(0, Math.min(maxLeft, startLeft + dx));
      const newTop = Math.max(0, Math.min(maxTop, startTop + dy));

      palette.style.setProperty('left', `${newLeft}px`, 'important');
      palette.style.setProperty('top', `${newTop}px`, 'important');
      palette.style.setProperty('right', 'auto', 'important');
      palette.style.setProperty('bottom', 'auto', 'important');
    };

    const onPointerUp = () => {
      if (!isDragging) {
        return;
      }
      isDragging = false;
      header.style.cursor = 'grab';
      document.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchmove', onPointerMove);
      document.removeEventListener('touchend', onPointerUp);
      this._persistenceManager.saveToolbarPosition({
        left: palette.offsetLeft,
        top: palette.offsetTop,
      });
    };

    const onPointerDown = (e) => {
      // 点击折叠按钮或其它按钮时不触发拖拽
      if (
        (e.target.closest && e.target.closest('.tui-image-editor-palette-toggle-btn')) ||
        e.target.tagName === 'BUTTON'
      ) {
        return;
      }

      const pos = getPointerPos(e);
      if (typeof pos.x !== 'number' || typeof pos.y !== 'number') {
        return;
      }

      isDragging = true;
      header.style.cursor = 'grabbing';
      startX = pos.x;
      startY = pos.y;

      startLeft = palette.offsetLeft;
      startTop = palette.offsetTop;

      document.addEventListener('mousemove', onPointerMove);
      document.addEventListener('mouseup', onPointerUp);
      document.addEventListener('touchmove', onPointerMove, { passive: false });
      document.addEventListener('touchend', onPointerUp);
    };

    header.addEventListener('mousedown', onPointerDown);
    header.addEventListener('touchstart', onPointerDown, { passive: true });

    this._paletteDragCleanup = () => {
      header.removeEventListener('mousedown', onPointerDown);
      header.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchmove', onPointerMove);
      document.removeEventListener('touchend', onPointerUp);
    };
  }

  /**
   * Attach layer palette toggle event for folding/expanding right layer panel
   * @private
   */
  _attachLayerPaletteToggleEvent() {
    const rightPalette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    if (!rightPalette) {
      return;
    }
    const toggleBtn = rightPalette.querySelector('.tui-image-editor-palette-toggle-btn');
    if (!toggleBtn) {
      return;
    }

    this._onToggleLayerPalette = (event) => {
      if (event) {
        event.stopPropagation();
      }
      rightPalette.classList.toggle('palette-collapsed');
      const isCollapsed = rightPalette.classList.contains('palette-collapsed');
      const collapseText = (this._locale && this._locale.localize('Collapse')) || '折叠';
      const expandText = (this._locale && this._locale.localize('Expand')) || '展开图层';

      toggleBtn.innerHTML = isCollapsed ? layerIcons.chevronDown : layerIcons.chevronUp;
      toggleBtn.setAttribute('tooltip-content', isCollapsed ? expandText : collapseText);
      this._persistenceManager.saveLayerCollapsed(isCollapsed);
      this.resizeEditor();
    };
    toggleBtn.addEventListener('click', this._onToggleLayerPalette);
  }

  /**
   * Attach drag event to right layer palette
   * @private
   */
  // eslint-disable-next-line complexity
  _attachLayerPaletteDragEvent() {
    const palette = this._selectedElement.querySelector('.tui-image-editor-right-palette');
    if (!palette) {
      return;
    }
    const header = palette.querySelector('.tui-image-editor-palette-header');
    if (!header) {
      return;
    }

    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;
    let isDragging = false;

    // eslint-disable-next-line complexity
    const onPointerMove = (e) => {
      if (!isDragging) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
      const pos = getPointerPos(e);
      if (typeof pos.x !== 'number' || typeof pos.y !== 'number') {
        return;
      }

      const dx = pos.x - startX;
      const dy = pos.y - startY;

      const workspace = palette.closest('.tui-image-editor-workspace') || this._selectedElement;
      const maxLeft =
        workspace && workspace.clientWidth
          ? Math.max(0, workspace.clientWidth - palette.offsetWidth)
          : 99999;
      const maxTop =
        workspace && workspace.clientHeight
          ? Math.max(0, workspace.clientHeight - palette.offsetHeight)
          : 99999;

      const newLeft = Math.max(0, Math.min(maxLeft, startLeft + dx));
      const newTop = Math.max(0, Math.min(maxTop, startTop + dy));

      palette.style.setProperty('left', `${newLeft}px`, 'important');
      palette.style.setProperty('top', `${newTop}px`, 'important');
      palette.style.setProperty('right', 'auto', 'important');
      palette.style.setProperty('bottom', 'auto', 'important');
    };

    const onPointerUp = () => {
      if (!isDragging) {
        return;
      }
      isDragging = false;
      header.style.cursor = 'grab';
      document.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchmove', onPointerMove);
      document.removeEventListener('touchend', onPointerUp);
      this._persistenceManager.saveLayerPosition({
        left: palette.offsetLeft,
        top: palette.offsetTop,
      });
    };

    const onPointerDown = (e) => {
      if (
        (e.target.closest && e.target.closest('.tui-image-editor-palette-toggle-btn')) ||
        e.target.tagName === 'BUTTON'
      ) {
        return;
      }

      const pos = getPointerPos(e);
      if (typeof pos.x !== 'number' || typeof pos.y !== 'number') {
        return;
      }

      isDragging = true;
      header.style.cursor = 'grabbing';
      startX = pos.x;
      startY = pos.y;

      startLeft = palette.offsetLeft;
      startTop = palette.offsetTop;

      document.addEventListener('mousemove', onPointerMove);
      document.addEventListener('mouseup', onPointerUp);
      document.addEventListener('touchmove', onPointerMove, { passive: false });
      document.addEventListener('touchend', onPointerUp);
    };

    header.addEventListener('mousedown', onPointerDown);
    header.addEventListener('touchstart', onPointerDown, { passive: true });

    this._layerPaletteDragCleanup = () => {
      header.removeEventListener('mousedown', onPointerDown);
      header.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchmove', onPointerMove);
      document.removeEventListener('touchend', onPointerUp);
    };
  }

  /**
   * Attach drag & drop image and clipboard paste events to canvas
   * @private
   */
  _attachCanvasDropAndPasteEvents() {
    const mainWrap =
      this._selectedElement.querySelector('.tui-image-editor-main') || this._selectedElement;

    this._onDragOver = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    this._onDrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const files = e.dataTransfer ? e.dataTransfer.files : null;
      this._addDroppedFiles(files);
    };

    this._onPaste = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (activeTag === 'input' || activeTag === 'textarea') {
        return;
      }
      const items = e.clipboardData ? e.clipboardData.items : null;
      this._addPastedItems(items, e);
    };

    mainWrap.addEventListener('dragover', this._onDragOver);
    mainWrap.addEventListener('drop', this._onDrop);
    document.addEventListener('paste', this._onPaste);

    this._canvasDropAndPasteCleanup = () => {
      mainWrap.removeEventListener('dragover', this._onDragOver);
      mainWrap.removeEventListener('drop', this._onDrop);
      document.removeEventListener('paste', this._onPaste);
    };
  }

  /**
   * Add dropped files as image layers
   * @param {FileList|null} files - File list
   * @private
   */
  _addDroppedFiles(files) {
    if (!files || files.length === 0) {
      return;
    }
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (file.type && file.type.indexOf('image/') === 0) {
        this._actions.main.addImage(file);
      }
    }
  }

  /**
   * Add pasted clipboard items as image layers
   * @param {DataTransferItemList|null} items - Data transfer items
   * @param {ClipboardEvent} e - Clipboard event
   * @private
   */
  _addPastedItems(items, e) {
    if (!items) {
      return;
    }
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type && item.type.indexOf('image/') === 0) {
        const blob = item.getAsFile();
        if (blob) {
          this._actions.main.addImage(blob);
          e.preventDefault();
        }
      }
    }
  }

  /**
   * Attach history popover outside click event
   * @private
   */
  _attachHistoryOutsideClick() {
    this._onDocumentClickForHistory = (event) => {
      const historyBtn = this._buttonElements[HISTORY_MENU];
      if (!historyBtn || !historyBtn.classList.contains('opened')) {
        return;
      }
      if (!historyBtn.contains(event.target)) {
        historyBtn.classList.remove('opened');
      }
    };
    document.addEventListener('click', this._onDocumentClickForHistory);
  }

  /**
   * Attach submenu mouse wheel horizontal scroll
   * @private
   */
  _attachSubmenuWheelEvent() {
    if (!this._subMenuElement) {
      return;
    }
    this._onSubmenuWheel = (e) => {
      if (e.deltaY) {
        e.preventDefault();
        this._subMenuElement.scrollLeft += e.deltaY;
      }
    };
    this._subMenuElement.addEventListener('wheel', this._onSubmenuWheel, { passive: false });
  }

  /**
   * 初始化顶部工具栏溢出监听与折叠交互
   * @private
   */
  _initToolbarOverflow() {
    if (!this._helpMenuBarElement || !this._moreMenuElement) {
      return;
    }

    this._onMoreBtnClick = (event) => {
      if (
        (event.target.closest && event.target.closest('.tie-more-dropdown-item')) ||
        (event.target.closest && event.target.closest('.tie-more-dropdown-panel'))
      ) {
        return;
      }
      event.stopPropagation();
      const isOpened = this._moreMenuElement.classList.toggle('opened');
      if (isOpened) {
        this._syncAllDropdownItemsStatus();
      }
    };
    this._moreMenuElement.addEventListener('click', this._onMoreBtnClick);

    this._onMoreDropdownClick = (event) => {
      const dropdownItem = event.target.closest && event.target.closest('.tie-more-dropdown-item');
      if (!dropdownItem || dropdownItem.classList.contains('disabled')) {
        return;
      }
      const menuName = dropdownItem.getAttribute('data-menu-name');
      this._moreMenuElement.classList.remove('opened');
      this._triggerOriginalMenuAction(menuName, event);
    };
    this._moreDropdownList.addEventListener('click', this._onMoreDropdownClick);

    this._onDocumentClickForMoreMenu = (event) => {
      if (this._moreMenuElement && this._moreMenuElement.classList.contains('opened')) {
        if (!this._moreMenuElement.contains(event.target)) {
          this._moreMenuElement.classList.remove('opened');
        }
      }
    };
    document.addEventListener('click', this._onDocumentClickForMoreMenu);

    this._updateToolbarOverflowBound = () => this._updateToolbarOverflow();

    if (typeof ResizeObserver !== 'undefined') {
      this._toolbarResizeObserver = new ResizeObserver(this._updateToolbarOverflowBound);
      const parent = this._helpMenuBarElement.parentElement || this._helpMenuBarElement;
      this._toolbarResizeObserver.observe(parent);
      if (this._subMenuElement) {
        this._toolbarResizeObserver.observe(this._subMenuElement);
      }
    } else {
      window.addEventListener('resize', this._updateToolbarOverflowBound);
    }

    this._updateToolbarOverflow();
  }

  /**
   * 触发原工具栏按钮的对应交互动作
   * @param {string} menuName - 菜单名称
   * @param {Event} [event] - 交互事件
   * @private
   */
  // eslint-disable-next-line complexity
  _triggerOriginalMenuAction(menuName, event) {
    if (!menuName) {
      return;
    }
    if (menuName === 'load') {
      const fileInput =
        this._buttonElements.load && this._buttonElements.load[0]
          ? this._buttonElements.load[0]
          : this._helpMenuBarElement.querySelector('input.tui-image-editor-load-btn');
      if (fileInput) {
        fileInput.click();
      }

      return;
    }
    if (menuName === 'download') {
      if (this._actions && this._actions.main && this._actions.main.download) {
        this._actions.main.download();
      } else {
        const downloadBtn = this._helpMenuBarElement.querySelector(
          '.tui-image-editor-download-btn'
        );
        if (downloadBtn) {
          downloadBtn.click();
        }
      }

      return;
    }
    if (menuName === 'history') {
      this.toggleHistoryMenu(event || {});

      return;
    }
    const origBtn = this._buttonElements[menuName];
    if (origBtn) {
      origBtn.click();
    }
  }

  /**
   * 响应式计算工具栏按钮宽度与溢出折叠
   * @private
   */
  // eslint-disable-next-line complexity
  _updateToolbarOverflow() {
    if (!this._helpMenuBarElement || !this._moreMenuElement) {
      return;
    }

    const parent = this._helpMenuBarElement.parentElement;
    const containerWidth = parent ? parent.offsetWidth : this._helpMenuBarElement.offsetWidth;
    if (!containerWidth || containerWidth <= 0) {
      return;
    }

    const items = Array.prototype.filter.call(
      this._helpMenuBarElement.children,
      (el) => el !== this._moreMenuElement
    );

    // eslint-disable-next-line complexity
    const getItemWidth = (el) => {
      const isPartition =
        el.classList.contains('tie-help-partition') ||
        el.classList.contains('tui-image-editor-help-partition');
      if (isPartition) {
        return 13;
      }
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (rect && rect.width > 0) {
        return rect.width + 4;
      }

      return el.offsetWidth > 0 ? el.offsetWidth + 4 : 34;
    };

    let totalWidth = 0;
    const widths = items.map((el) => {
      const w = getItemWidth(el);
      totalWidth += w;

      return w;
    });

    if (totalWidth <= containerWidth) {
      forEach(items, (el) => el.classList.remove('tie-overflow-hidden'));
      this._moreMenuElement.style.display = 'none';
      this._moreMenuElement.classList.remove('opened');
      this._moreDropdownList.innerHTML = '';
      this._updateSubmenuOverflow();

      return;
    }

    const moreBtnWidth = 34;
    const availableWidth = containerWidth - moreBtnWidth;

    let currentWidth = 0;
    let splitIndex = items.length;

    for (let i = 0; i < items.length; i += 1) {
      if (currentWidth + widths[i] <= availableWidth) {
        currentWidth += widths[i];
      } else {
        splitIndex = i;
        break;
      }
    }

    if (splitIndex > 0) {
      const lastVisible = items[splitIndex - 1];
      if (
        lastVisible.classList.contains('tie-help-partition') ||
        lastVisible.classList.contains('tui-image-editor-help-partition')
      ) {
        splitIndex -= 1;
      }
    }

    for (let i = 0; i < items.length; i += 1) {
      if (i < splitIndex) {
        items[i].classList.remove('tie-overflow-hidden');
      } else {
        items[i].classList.add('tie-overflow-hidden');
      }
    }

    this._moreMenuElement.style.display = 'inline-flex';
    this._renderMoreDropdown(items.slice(splitIndex));
    this._updateSubmenuOverflow();
  }

  /**
   * 渲染下拉菜单中的折叠项
   * @param {Array.<HTMLElement>} overflowItems - 被折叠隐藏的元素列表
   * @private
   */
  // eslint-disable-next-line complexity
  _renderMoreDropdown(overflowItems) {
    if (!this._moreDropdownList) {
      return;
    }
    this._moreDropdownList.innerHTML = '';

    let prevWasPartition = true;

    // eslint-disable-next-line complexity
    forEach(overflowItems, (item) => {
      const isPartition =
        item.classList.contains('tie-help-partition') ||
        item.classList.contains('tui-image-editor-help-partition');

      if (isPartition) {
        if (!prevWasPartition) {
          const partLi = document.createElement('li');
          partLi.className = 'tie-more-dropdown-partition';
          this._moreDropdownList.appendChild(partLi);
          prevWasPartition = true;
        }

        return;
      }

      const match = item.className.match(/tie-btn-([a-zA-Z0-9]+)/);
      const menuName = match ? match[1] : '';
      if (!menuName) {
        return;
      }

      prevWasPartition = false;

      const titleKey = HELP_MENU_TITLE_KEYS[menuName] || menuName;
      const title =
        this._locale.localize(titleKey) || item.getAttribute('tooltip-content') || menuName;

      const svg = item.querySelector('svg');
      const iconHtml = svg ? svg.outerHTML : '';

      const isEnabled = item.classList.contains('enabled');
      const isActive = item.classList.contains('active') || item.classList.contains(CLASS_NAME_ON);

      const dropdownItem = document.createElement('li');
      dropdownItem.className = `tie-more-dropdown-item help ${isActive ? 'active' : ''} ${
        isEnabled ? 'enabled' : 'disabled'
      }`;
      dropdownItem.setAttribute('data-menu-name', menuName);
      dropdownItem.innerHTML = `${iconHtml}<span>${title}</span>`;

      this._moreDropdownList.appendChild(dropdownItem);
    });

    const lastChild = this._moreDropdownList.lastElementChild;
    if (lastChild && lastChild.classList.contains('tie-more-dropdown-partition')) {
      this._moreDropdownList.removeChild(lastChild);
    }
  }

  /**
   * 同步下拉菜单中指定项的激活与禁用状态
   * @param {string} menuName - 菜单名称
   * @private
   */
  // eslint-disable-next-line complexity
  _syncDropdownItemStatus(menuName) {
    if (!this._moreDropdownList) {
      return;
    }
    const origBtn = this._buttonElements[menuName];
    const dropdownItem = this._moreDropdownList.querySelector(`[data-menu-name="${menuName}"]`);
    if (!origBtn || !dropdownItem) {
      return;
    }
    const isEnabled = origBtn.classList.contains('enabled');
    const isActive =
      origBtn.classList.contains('active') || origBtn.classList.contains(CLASS_NAME_ON);

    dropdownItem.classList[isEnabled ? 'remove' : 'add']('disabled');
    dropdownItem.classList[isEnabled ? 'add' : 'remove']('enabled');
    dropdownItem.classList[isActive ? 'add' : 'remove']('active');
  }

  /**
   * 全量同步下拉菜单中所有项的激活与禁用状态
   * @private
   */
  _syncAllDropdownItemsStatus() {
    if (!this._moreDropdownList) {
      return;
    }
    const items = this._moreDropdownList.querySelectorAll('.tie-more-dropdown-item');
    forEach(items, (dropdownItem) => {
      const menuName = dropdownItem.getAttribute('data-menu-name');
      if (menuName && this._buttonElements[menuName]) {
        this._syncDropdownItemStatus(menuName);
      }
    });
  }

  /**
   * 创建子菜单栏的“更多”按钮与下拉面板
   * @private
   */
  _makeSubmenuMoreElement() {
    if (!this._subMenuElement || !this._selectedElement) {
      return;
    }
    const moreWrap = document.createElement('div');
    moreWrap.className = 'tie-submenu-more-wrap';
    moreWrap.title = this._locale.localize('More');
    moreWrap.innerHTML = `
      <button type="button" class="tie-submenu-more-btn" aria-label="${this._locale.localize(
        'More'
      )}">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
          <circle cx="6" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="18" cy="12" r="2" />
        </svg>
      </button>
      <div class="tie-submenu-more-panel">
        <div class="tie-submenu-more-content"></div>
      </div>
    `;

    const optionsInfo = this._selectedElement.querySelector('.tui-image-editor-options-info');
    if (optionsInfo && optionsInfo.parentElement) {
      optionsInfo.parentElement.insertBefore(moreWrap, optionsInfo);
    } else if (this._subMenuElement.parentElement) {
      this._subMenuElement.parentElement.appendChild(moreWrap);
    }

    this._submenuMoreElement = moreWrap;
    this._submenuMorePanel = moreWrap.querySelector('.tie-submenu-more-panel');
    this._submenuMoreContent = moreWrap.querySelector('.tie-submenu-more-content');

    this._onSubmenuMoreBtnClick = (event) => {
      // 避免下拉项本身的点击冒泡触发 toggle
      if (event.target.closest && event.target.closest('.tie-submenu-more-panel')) {
        return;
      }
      event.stopPropagation();
      this._submenuMoreElement.classList.toggle('opened');
    };
    this._submenuMoreElement.addEventListener('click', this._onSubmenuMoreBtnClick);

    this._onDocumentClickForSubmenuMore = (event) => {
      if (this._submenuMoreElement && this._submenuMoreElement.classList.contains('opened')) {
        if (!this._submenuMoreElement.contains(event.target)) {
          this._submenuMoreElement.classList.remove('opened');
        }
      }
    };
    document.addEventListener('click', this._onDocumentClickForSubmenuMore);

    // 当子菜单内部点击（例如切换分类分段控制器）时，延迟重新计算溢出
    this._onSubMenuContentClick = () => {
      setTimeout(() => {
        this._updateSubmenuOverflow();
      }, 50);
    };
    this._subMenuElement.addEventListener('click', this._onSubMenuContentClick);
  }

  /**
   * 收集当前子菜单中真正被容器右边界截断的可见操作项
   * @param {HTMLElement} currentSubmenuEl - 当前激活的子菜单 DOM 元素
   * @returns {Array.<HTMLElement>} 截断/溢出的元素数组
   * @private
   */
  // eslint-disable-next-line complexity
  _collectSubmenuOverflowItems(currentSubmenuEl) {
    if (!this._subMenuElement || !currentSubmenuEl) {
      return [];
    }
    const subRect = this._subMenuElement.getBoundingClientRect();
    const rightBoundary = subRect.right - 28;
    const overflowItems = [];

    // 选择器：对于 filter，优先查找具体的 chip；对于其他菜单，查找按钮。杜绝查找父容器 .tui-filter-item
    const candidates = currentSubmenuEl.querySelectorAll(
      '.tui-filter-chip, .tui-image-editor-button'
    );

    // eslint-disable-next-line complexity
    forEach(candidates, (el) => {
      // 排除滤镜分类切换的分段控制器按钮
      if (el.closest && el.closest('.tie-filter-category-segment')) {
        return;
      }

      // 必须是当前在页面上可见的元素（过滤 display: none 的未激活分类）
      if (!el.offsetParent && el.offsetWidth === 0 && el.offsetHeight === 0) {
        return;
      }

      const itemRect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!itemRect || itemRect.width === 0) {
        return;
      }

      // 只有物理右边界超出可视区域右边缘的项才算溢出截断
      if (itemRect.right > rightBoundary) {
        overflowItems.push(el);
      }
    });

    return overflowItems;
  }

  /**
   * 响应式计算子菜单栏（options-bar）的溢出并更新“更多”按钮
   * @private
   */
  // eslint-disable-next-line complexity
  _updateSubmenuOverflow() {
    if (!this._subMenuElement || !this._submenuMoreElement) {
      return;
    }
    if (!this.submenu) {
      this._submenuMoreElement.style.display = 'none';
      this._submenuMoreElement.classList.remove('opened');
      if (this._submenuMoreContent) {
        this._submenuMoreContent.innerHTML = '';
      }

      return;
    }

    const currentSubmenuEl = this._subMenuElement.querySelector(
      `.tui-image-editor-menu-${this.submenu}`
    );
    if (!currentSubmenuEl) {
      this._submenuMoreElement.style.display = 'none';
      this._submenuMoreElement.classList.remove('opened');

      return;
    }

    const overflowItems = this._collectSubmenuOverflowItems(currentSubmenuEl);

    // 如果没有任何项被截断，完全隐藏“更多”按钮并收起面板
    if (!overflowItems || overflowItems.length === 0) {
      this._submenuMoreElement.style.display = 'none';
      this._submenuMoreElement.classList.remove('opened');
      if (this._submenuMoreContent) {
        this._submenuMoreContent.innerHTML = '';
      }

      return;
    }

    // 存在真正被截断项时展示“更多”按钮
    this._submenuMoreElement.style.display = 'inline-flex';
    this._renderSubmenuMoreDropdown(overflowItems);
  }

  /**
   * 渲染子菜单溢出下拉列表
   * @param {Array.<HTMLElement>} overflowItems - 被截断的元素数组
   * @private
   */
  // eslint-disable-next-line complexity
  _renderSubmenuMoreDropdown(overflowItems) {
    if (!this._submenuMoreContent) {
      return;
    }
    this._submenuMoreContent.innerHTML = '';

    // eslint-disable-next-line complexity
    forEach(overflowItems, (el) => {
      let labelText = '';
      const textEl = el.querySelector && el.querySelector('.tui-filter-chip-text, label, span');
      if (textEl && textEl.textContent) {
        labelText = textEl.textContent.trim();
      } else if (el.textContent) {
        labelText = el.textContent.trim();
      }
      if (!labelText) {
        labelText = el.getAttribute('tooltip-content') || el.getAttribute('title') || '';
      }
      if (!labelText) {
        return;
      }

      const dropItem = document.createElement('div');
      const isInputChecked = el.querySelector && el.querySelector('input:checked');
      const isElActive = el.classList.contains('active');
      const isActive = Boolean(isInputChecked || isElActive);

      dropItem.className = `tie-submenu-more-item ${isActive ? 'active' : ''}`;
      dropItem.textContent = labelText;

      dropItem.addEventListener('click', (event) => {
        event.stopPropagation();
        this._submenuMoreElement.classList.remove('opened');

        const input = el.querySelector && el.querySelector('input[type="checkbox"], button');
        if (input) {
          input.click();
        } else {
          el.click();
        }

        if (el.scrollIntoView) {
          el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      });

      this._submenuMoreContent.appendChild(dropItem);
    });
  }

  /**
   * 更新顶部第二层工具栏的激活工具徽章
   * @param {string} [menuName] - 激活的工具菜单名
   * @private
   */
  _updateActiveToolBadge(menuName) {
    if (!this._selectedElement) {
      return;
    }
    const { title, iconHtml } = getActiveToolDisplayInfo(
      menuName,
      this._locale,
      this._buttonElements
    );
    const badgeTitleEl = this._selectedElement.querySelector(
      '.tui-image-editor-active-tool-badge .active-tool-title, .tui-image-editor-active-tool-badge .tui-image-editor-active-tool-title'
    );
    const badgeIconEl = this._selectedElement.querySelector(
      '.tui-image-editor-active-tool-badge .active-tool-icon, .tui-image-editor-active-tool-badge .tui-image-editor-active-tool-icon'
    );

    if (badgeTitleEl) {
      badgeTitleEl.textContent = title;
    }
    if (badgeIconEl) {
      badgeIconEl.innerHTML = iconHtml;
    }
  }

  /**
   * Activate help menus for zoom.
   * @private
   */
  _activateZoomMenus() {
    forEach(ZOOM_HELP_MENUS, (menu) => {
      this.changeHelpButtonEnabled(menu, true);
    });
  }

  /**
   * make array for help menu output, including partitions.
   * @returns {Array}
   * @private
   */
  _makeHelpMenuWithPartition() {
    return makeHelpMenuWithPartitions();
  }

  /**
   * Add help menu
   * @private
   */
  _addHelpMenus() {
    const helpMenuWithPartition = this._makeHelpMenuWithPartition();

    forEach(helpMenuWithPartition, (menuName) => {
      if (!menuName) {
        this._makeMenuPartitionElement();
      } else {
        const useIconTypes =
          menuName === 'viewOriginal'
            ? ['normal', 'active', 'hover', 'disabled']
            : ['normal', 'disabled', 'hover'];
        this._makeMenuElement(menuName, useIconTypes, 'help');

        this._buttonElements[menuName] = this._helpMenuBarElement.querySelector(
          `.tie-btn-${menuName}`
        );
      }
    });

    this._makeMoreMenuElement();
  }

  /**
   * 创建“更多”按钮及下拉面板元素
   * @private
   */
  _makeMoreMenuElement() {
    const moreLi = document.createElement('li');
    moreLi.className = `${cls('item')} tie-btn-more-menu`;
    moreLi.setAttribute('tooltip-content', this._locale.localize('More'));
    moreLi.innerHTML = `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <circle cx="6" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="18" cy="12" r="2" />
      </svg>
      <div class="tie-more-dropdown-panel">
        <ul class="tie-more-dropdown-list"></ul>
      </div>
    `;
    this._helpMenuBarElement.appendChild(moreLi);
    this._moreMenuElement = moreLi;
    this._moreDropdownPanel = moreLi.querySelector('.tie-more-dropdown-panel');
    this._moreDropdownList = moreLi.querySelector('.tie-more-dropdown-list');
  }

  /**
   * Make menu partition element
   * @private
   */
  _makeMenuPartitionElement() {
    const partitionElement = document.createElement('li');
    const partitionInnerElement = document.createElement('div');
    partitionElement.className = `${cls('item')} ${cls('help-partition')}`;
    partitionInnerElement.className = cls('icpartition');
    partitionElement.appendChild(partitionInnerElement);

    this._helpMenuBarElement.appendChild(partitionElement);
  }

  /**
  /**
   * Enhance special menu button (load, download, viewOriginal)
   * @param {HTMLElement} btnElement - button element
   * @param {string} menuName - menu name
   * @private
   */
  _enhanceSpecialMenuButton(btnElement, menuName) {
    if (['load', 'addImage', 'download', 'viewOriginal', 'zoomReset'].indexOf(menuName) > -1) {
      btnElement.classList.add('enabled');
    }
    if (menuName === 'load') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.className = 'tui-image-editor-load-btn';
      btnElement.appendChild(fileInput);
    }
    if (menuName === 'addImage') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.className = 'tui-image-editor-add-image-btn';
      fileInput.accept = 'image/*';
      btnElement.appendChild(fileInput);
    }
    if (menuName === 'download') {
      btnElement.classList.add('tui-image-editor-download-btn');
    }
  }

  /**
   * Make menu button element
   * @param {string} menuName - menu name
   * @param {Array} useIconTypes - Possible values are  ['normal', 'active', 'hover', 'disabled']
   * @param {string} menuType - 'normal' or 'help'
   * @private
   */
  _makeMenuElement(menuName, useIconTypes = ['normal', 'active', 'hover'], menuType = 'normal') {
    const btnElement = document.createElement('li');

    this._addTooltipAttribute(btnElement, menuName);
    btnElement.className = `tie-btn-${menuName} ${cls('item')} ${menuType}`;
    if (menuName === 'zoomReset') {
      btnElement.innerHTML = `<span class="tie-zoom-reset-btn-text">100%</span>`;
    } else if (menuName === 'addImage') {
      btnElement.innerHTML = `<svg class="svg_ic-menu" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="9" y1="11" x2="15" y2="11"/></svg>`;
    } else {
      btnElement.innerHTML = this.theme.makeMenSvgIconSet(useIconTypes, menuName);
    }

    this._enhanceSpecialMenuButton(btnElement, menuName);

    const targetContainer = menuType === 'normal' ? this._menuBarElement : this._helpMenuBarElement;
    targetContainer.appendChild(btnElement);
  }

  /**
   * Add help action event
   * @private
   */
  _addHelpActionEvent() {
    forEach(HELP_MENUS, (helpName) => {
      const btnEl = this._buttonElements[helpName];
      if (btnEl) {
        this.eventHandler[helpName] = (event) => this._actions.main[helpName](event);
        btnEl.addEventListener('click', this.eventHandler[helpName]);
      }
    });
  }

  /**
   * Remove help action event
   * @private
   */
  _removeHelpActionEvent() {
    forEach(HELP_MENUS, (helpName) => {
      const btnEl = this._buttonElements[helpName];
      if (btnEl) {
        btnEl.removeEventListener('click', this.eventHandler[helpName]);
      }
    });
  }

  /**
   * Add history
   * @param {Command|string} command - command or command name
   */
  _addHistory(command) {
    if (!isSilentCommand(command)) {
      const historyTitle =
        typeof command === 'string' ? { name: command } : getHistoryTitle(command);

      if (this._historyMenu) {
        this._historyMenu.add(historyTitle);
      }
    }
  }

  /**
   * Init history
   */
  initHistory() {
    if (this._historyMenu) {
      this._historyMenu.init();
    }
  }

  /**
   * Clear history
   */
  clearHistory() {
    if (this._historyMenu) {
      this._historyMenu.clear();
    }
  }

  /**
   * Select prev history
   */
  _selectPrevHistory() {
    if (this._historyMenu) {
      this._historyMenu.prev();
    }
  }

  /**
   * Select next history
   */
  _selectNextHistory() {
    if (this._historyMenu) {
      this._historyMenu.next();
    }
  }

  /**
   * Toggle history menu
   * @param {object} event - event object
   */
  toggleHistoryMenu(event) {
    const { target } = event;
    const item = target.closest(`.${HISTORY_PANEL_CLASS_NAME}`);

    if (item) {
      return;
    }

    const historyButton = this._buttonElements[HISTORY_MENU];
    if (!historyButton) {
      return;
    }
    const historyButtonClassList = historyButton.classList;

    historyButtonClassList.toggle('opened');
  }

  /**
   * Add attribute for menu tooltip
   * @param {HTMLElement} element - menu element
   * @param {string} tooltipName - tooltipName
   * @private
   */
  _addTooltipAttribute(element, tooltipName) {
    element.setAttribute(
      'tooltip-content',
      this._locale.localize(tooltipName.replace(/^[a-z]/g, ($0) => $0.toUpperCase()))
    );
  }

  /**
   * Add download event
   * @private
   */
  _addDownloadEvent() {
    this.eventHandler.download = () => this._actions.main.download();
    forEach(this._buttonElements.download, (element) => {
      element.addEventListener('click', this.eventHandler.download);
    });
  }

  _removeDownloadEvent() {
    forEach(this._buttonElements.download, (element) => {
      element.removeEventListener('click', this.eventHandler.download);
    });
  }

  /**
   * Add load event
   * @private
   */
  _addLoadEvent() {
    this.eventHandler.loadImage = (event) => {
      const [file] = event.target.files;
      if (file) {
        this._actions.main.load(file);
        event.target.value = '';
      }
    };

    forEach(this._buttonElements.load, (element) => {
      element.addEventListener('change', this.eventHandler.loadImage);
    });
  }

  /**
   * Remove load event
   * @private
   */
  _removeLoadEvent() {
    forEach(this._buttonElements.load, (element) => {
      element.removeEventListener('change', this.eventHandler.loadImage);
    });
  }

  /**
   * Add add-image event
   * @private
   */
  _addImageEvent() {
    this.eventHandler.addImage = (event) => {
      const [file] = event.target.files;
      if (file) {
        this._actions.main.addImage(file);
        event.target.value = '';
      }
    };

    forEach(this._buttonElements.addImage, (element) => {
      element.addEventListener('change', this.eventHandler.addImage);
    });
  }

  /**
   * Remove add-image event
   * @private
   */
  _removeAddImageEvent() {
    forEach(this._buttonElements.addImage, (element) => {
      element.removeEventListener('change', this.eventHandler.addImage);
    });
  }

  /**
   * Add menu event
   * @param {string} menuName - menu name
   * @private
   */
  _addMainMenuEvent(menuName) {
    this.eventHandler[menuName] = () => this.changeMenu(menuName);
    this._buttonElements[menuName].addEventListener('click', this.eventHandler[menuName]);
  }

  /**
   * Add menu event
   * @param {string} menuName - menu name
   * @private
   */
  _addSubMenuEvent(menuName) {
    this[menuName].addEvent(this._actions[menuName]);
    this[menuName].on(eventNames.INPUT_BOX_EDITING_STARTED, () =>
      this.fire(eventNames.INPUT_BOX_EDITING_STARTED)
    );
    this[menuName].on(eventNames.INPUT_BOX_EDITING_STOPPED, () =>
      this.fire(eventNames.INPUT_BOX_EDITING_STOPPED)
    );
    this[menuName].on('toolConfigChanged', (config) => {
      this._persistenceManager.saveToolConfig(menuName, config);
    });
  }

  /**
   * Add menu event
   * @private
   */
  _addMenuEvent() {
    forEach(this.options.menu, (menuName) => {
      this._addMainMenuEvent(menuName);
      this._addSubMenuEvent(menuName);
    });
  }

  /**
   * Remove menu event
   * @private
   */
  _removeMainMenuEvent() {
    forEach(this.options.menu, (menuName) => {
      this._buttonElements[menuName].removeEventListener('click', this.eventHandler[menuName]);
      this[menuName].off(eventNames.INPUT_BOX_EDITING_STARTED);
      this[menuName].off(eventNames.INPUT_BOX_EDITING_STOPPED);
      this[menuName].off('toolConfigChanged');
    });
  }

  /**
   * Clear persistent configuration from storage
   */
  clearPersistentConfig() {
    if (this._persistenceManager) {
      this._persistenceManager.clear();
    }
  }

  /**
   * Get persistent configuration snapshot
   * @returns {Object}
   */
  getPersistentConfig() {
    return this._persistenceManager ? this._persistenceManager.getState() : {};
  }

  /**
   * Get editor area element
   * @returns {HTMLElement} editor area html element
   * @ignore
   */
  getEditorArea() {
    return this._editorElement;
  }

  /**
   * Add event for menu items
   * @ignore
   */
  activeMenuEvent() {
    if (this._initMenuEvent) {
      return;
    }

    this._addHelpActionEvent();
    this._addDownloadEvent();
    this._addMenuEvent();
    this._initMenu();
    if (this._historyMenu) {
      this._historyMenu.addEvent(this._actions.history);
    }
    this._initMenuEvent = true;
  }

  /**
   * Remove ui event
   * @private
   */
  // eslint-disable-next-line complexity
  _removeUiEvent() {
    this._removeHelpActionEvent();
    this._removeDownloadEvent();
    this._removeLoadEvent();
    this._removeAddImageEvent();
    this._removeMainMenuEvent();
    if (this._historyMenu) {
      this._historyMenu.removeEvent();
    }
    if (this._onToggleLayerPalette) {
      const rightPalette =
        this._selectedElement &&
        this._selectedElement.querySelector('.tui-image-editor-right-palette');
      const layerToggleBtn =
        rightPalette && rightPalette.querySelector('.tui-image-editor-palette-toggle-btn');
      if (layerToggleBtn) {
        layerToggleBtn.removeEventListener('click', this._onToggleLayerPalette);
      }
      this._onToggleLayerPalette = null;
    }
    if (this._layerPaletteDragCleanup) {
      this._layerPaletteDragCleanup();
      this._layerPaletteDragCleanup = null;
    }
    if (this._canvasDropAndPasteCleanup) {
      this._canvasDropAndPasteCleanup();
      this._canvasDropAndPasteCleanup = null;
    }
    if (this._onDocumentClickForHistory) {
      document.removeEventListener('click', this._onDocumentClickForHistory);
    }
    const toggleBtn =
      this._selectedElement &&
      this._selectedElement.querySelector('.tui-image-editor-palette-toggle-btn');
    if (toggleBtn && this._onTogglePalette) {
      toggleBtn.removeEventListener('click', this._onTogglePalette);
    }
    if (this._paletteDragCleanup) {
      this._paletteDragCleanup();
      this._paletteDragCleanup = null;
    }
    if (this._subMenuElement && this._onSubmenuWheel) {
      this._subMenuElement.removeEventListener('wheel', this._onSubmenuWheel);
      this._onSubmenuWheel = null;
    }
    if (this._toolbarResizeObserver) {
      this._toolbarResizeObserver.disconnect();
      this._toolbarResizeObserver = null;
    }
    if (this._updateToolbarOverflowBound) {
      window.removeEventListener('resize', this._updateToolbarOverflowBound);
      this._updateToolbarOverflowBound = null;
    }
    if (this._onDocumentClickForMoreMenu) {
      document.removeEventListener('click', this._onDocumentClickForMoreMenu);
      this._onDocumentClickForMoreMenu = null;
    }
    if (this._moreMenuElement && this._onMoreBtnClick) {
      this._moreMenuElement.removeEventListener('click', this._onMoreBtnClick);
      this._onMoreBtnClick = null;
    }
    if (this._moreDropdownList && this._onMoreDropdownClick) {
      this._moreDropdownList.removeEventListener('click', this._onMoreDropdownClick);
      this._onMoreDropdownClick = null;
    }
    if (this._onDocumentClickForSubmenuMore) {
      document.removeEventListener('click', this._onDocumentClickForSubmenuMore);
      this._onDocumentClickForSubmenuMore = null;
    }
    if (this._submenuMoreElement && this._onSubmenuMoreBtnClick) {
      this._submenuMoreElement.removeEventListener('click', this._onSubmenuMoreBtnClick);
      this._onSubmenuMoreBtnClick = null;
    }
    if (this._subMenuElement && this._onSubMenuContentClick) {
      this._subMenuElement.removeEventListener('click', this._onSubMenuContentClick);
      this._onSubMenuContentClick = null;
    }
  }

  /**
   * Destroy all menu instance
   * @private
   */
  _destroyAllMenu() {
    forEach(this.options.menu, (menuName) => {
      this[menuName].destroy();
    });

    if (this._historyMenu) {
      this._historyMenu.destroy();
    }
    if (this.layer) {
      this.layer.destroy();
    }
  }

  /**
   * Init canvas
   * @ignore
   */
  initCanvas() {
    const loadImageInfo = this._getLoadImage();
    if (loadImageInfo.path) {
      this._actions.main.initLoadImage(loadImageInfo.path, loadImageInfo.name).then(() => {
        this.activeMenuEvent();
      });
    }

    this._addLoadEvent();
    this._addImageEvent();
    if (this.layer) {
      this.layer.initCanvas();
    }

    const gridVisual = document.createElement('div');

    gridVisual.className = cls('grid-visual');
    const grid = `<table>
           <tr><td class="dot left-top"></td><td></td><td class="dot right-top"></td></tr>
           <tr><td></td><td></td><td></td></tr>
           <tr><td class="dot left-bottom"></td><td></td><td class="dot right-bottom"></td></tr>
         </table>`;
    gridVisual.innerHTML = grid;
    this._editorContainerElement = this._editorElement.querySelector(
      '.tui-image-editor-canvas-container'
    );
    this._editorContainerElement.appendChild(gridVisual);
  }

  /**
   * get editor area element
   * @returns {Object} load image option
   * @private
   */
  _getLoadImage() {
    return this.options.loadImage;
  }

  /**
   * change menu
   * @param {string} menuName - menu name
   * @param {boolean} toggle - whether toogle or not
   * @param {boolean} discardSelection - discard selection
   * @ignore
   */
  changeMenu(menuName, toggle = true, discardSelection = true) {
    if (!this._submenuChangeTransection) {
      this._submenuChangeTransection = true;
      try {
        this._changeMenu(menuName, toggle, discardSelection);
      } finally {
        this._submenuChangeTransection = false;
      }
    }
  }

  /**
  /**
   * Deactivate current submenu
   * @param {boolean} discardSelection - discard selection
   * @private
   */
  // eslint-disable-next-line complexity
  _deactivateSubmenu(discardSelection) {
    if (!this.submenu) {
      return;
    }
    if (this._submenuMoreElement) {
      this._submenuMoreElement.classList.remove('opened');
      this._submenuMoreElement.style.display = 'none';
      if (this._submenuMoreContent) {
        this._submenuMoreContent.innerHTML = '';
      }
    }
    const currentMenu = this.submenu;
    this._buttonElements[currentMenu].classList.remove('active');
    this._mainElement.classList.remove(`tui-image-editor-menu-${currentMenu}`);
    if (this._selectedElement) {
      this._selectedElement.classList.remove(`tui-image-editor-menu-${currentMenu}`);
    }
    if (this._actions && this._actions.main) {
      if (discardSelection && this._actions.main.discardSelection) {
        this._actions.main.discardSelection();
      }
      if (this._actions.main.changeSelectableAll) {
        this._actions.main.changeSelectableAll(true);
      }
    }
    if (this[currentMenu] && this[currentMenu].changeStandbyMode) {
      this[currentMenu].changeStandbyMode();
    }
  }

  /**
   * change menu
   * @param {string} menuName - menu name
   * @param {boolean} toggle - whether toggle or not
   * @param {boolean} discardSelection - discard selection
   * @private
   */
  _changeMenu(menuName, toggle, discardSelection) {
    const isSameMenu = this.submenu === menuName;
    this._deactivateSubmenu(discardSelection);

    if (isSameMenu && toggle) {
      this.submenu = null;
      this._updateActiveToolBadge(null);
      this._persistenceManager.saveActiveMenu(null);
    } else {
      this._buttonElements[menuName].classList.add('active');
      this._mainElement.classList.add(`tui-image-editor-menu-${menuName}`);
      if (this._selectedElement) {
        this._selectedElement.classList.add(`tui-image-editor-menu-${menuName}`);
      }
      this.submenu = menuName;
      this._updateActiveToolBadge(menuName);
      this[this.submenu].changeStartMode();
      this._persistenceManager.saveActiveMenu(menuName);
    }

    this.resizeEditor();
  }

  /**
   * Init menu
   * @private
   */
  // eslint-disable-next-line complexity
  _initMenu() {
    let targetMenu = this.options.initMenu;
    if (!targetMenu) {
      const savedMenu = this._persistenceManager.getActiveMenu();
      if (savedMenu && this.options.menu.indexOf(savedMenu) > -1) {
        targetMenu = savedMenu;
      }
    }

    if (targetMenu && this._buttonElements[targetMenu]) {
      const evt = document.createEvent('MouseEvents');
      evt.initEvent('click', true, false);
      this._buttonElements[targetMenu].dispatchEvent(evt);
    }

    if (this.icon) {
      this.icon.registerDefaultIcon();
    }
  }

  /**
   * Get canvas max Dimension
   * @returns {Object} - width & height of editor
   * @private
   */
  _getCanvasMaxDimension() {
    const { maxWidth, maxHeight } = this._editorContainerElement.style;
    const width = parseFloat(maxWidth);
    const height = parseFloat(maxHeight);

    return {
      width,
      height,
    };
  }

  /**
   * Set editor position
   * @param {string} menuBarPosition - top or right or bottom or left
   * @private
   */
  // eslint-disable-next-line complexity
  _setEditorPosition(menuBarPosition) {
    const { width, height } = this._getCanvasMaxDimension();
    const editorElementStyle = this._editorElement.style;
    let top = 0;
    let left = 0;

    if (this.submenu) {
      if (menuBarPosition === 'bottom') {
        if (height > this._editorElementWrap.scrollHeight - 150) {
          top = (height - this._editorElementWrap.scrollHeight) / 2;
        } else {
          top = (150 / 2) * -1;
        }
      } else if (menuBarPosition === 'top') {
        if (height > this._editorElementWrap.offsetHeight - 150) {
          top = 150 / 2 - (height - (this._editorElementWrap.offsetHeight - 150)) / 2;
        } else {
          top = 150 / 2;
        }
      } else if (menuBarPosition === 'left') {
        if (width > this._editorElementWrap.offsetWidth - 248) {
          left = 248 / 2 - (width - (this._editorElementWrap.offsetWidth - 248)) / 2;
        } else {
          left = 248 / 2;
        }
      } else if (menuBarPosition === 'right') {
        if (width > this._editorElementWrap.scrollWidth - 248) {
          left = (width - this._editorElementWrap.scrollWidth) / 2;
        } else {
          left = (248 / 2) * -1;
        }
      }
    }
    editorElementStyle.top = `${top}px`;
    editorElementStyle.left = `${left}px`;
  }
}

CustomEvents.mixin(Ui);

export default Ui;
