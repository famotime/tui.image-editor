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
import Stitch from '@/ui/stitch';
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
import { makeHelpMenuWithPartitions } from '@/ui/helpMenu';
import PaletteManager from '@/ui/paletteManager';
import OverflowMenu from '@/ui/overflowMenu';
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
  Stitch,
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
const KEEP_SELECTION_MENUS = ['crop', 'resize', 'flip', 'rotate', 'stitch', 'filter'];
const ZOOM_BUTTON_TYPE = {
  ZOOM_IN: 'zoomIn',
  HAND: 'hand',
};

// 工具分组定义：构图与选区、绘制与修饰、矢量与标注、效果与蒙版
const TOOL_GROUPS = [
  ['crop', 'resize', 'compress', 'rotate', 'flip', 'stitch', 'lasso'],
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
    if (this._zoomRatioTimer) {
      clearTimeout(this._zoomRatioTimer);
      this._zoomRatioTimer = null;
    }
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
          cornerSize: 9,
          cornerColor: '#ffffff',
          cornerStrokeColor: 'rgba(0, 0, 0, 0.45)',
          transparentCorners: false,
          lineWidth: 2,
          borderColor: 'rgba(255, 255, 255, 0.92)',
          borderScaleFactor: 1.5,
          borderDashArray: [4, 3],
          padding: 4,
          rotatingPointOffset: 24,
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
          'crop',
          'flip',
          'rotate',
          'stitch',
          'compress',
          'draw',
          'eraser',
          'lasso',
          'shape',
          'icon',
          'text',
          'mosaic',
          'annotation',
          'mask',
          'filter',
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
      if (this._zoomRatioElement) {
        this._zoomRatioElement.style.opacity = '0';
      }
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

    const layerEnabled = isPanelEnabled('layer');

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
        layerEnabled,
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

    this._paletteManager = new PaletteManager({
      rootElement: this._selectedElement,
      locale: this._locale,
      persistenceManager: this._persistenceManager,
      onResize: () => this.resizeEditor(),
    });
    this._overflowMenu = new OverflowMenu({
      locale: this._locale,
      actions: this._actions,
      getSubmenu: () => this.submenu,
      onToggleHistory: (event) => this.toggleHistoryMenu(event),
    });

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
    if (layerEnabled && rightPalette && this._actions.layer) {
      this.layer = new Layer(
        rightPalette,
        {
          locale: this._locale,
          theme: this.theme,
        },
        this._actions.layer
      );
    }

    this._overflowMenu.init({
      helpMenuBarElement: this._helpMenuBarElement,
      subMenuElement: this._subMenuElement,
      selectedElement: this._selectedElement,
      buttonElements: this._buttonElements,
    });
    this._moreMenuElement = this._overflowMenu.moreMenuElement;
    this._moreDropdownPanel = this._overflowMenu.moreDropdownPanel;
    this._moreDropdownList = this._overflowMenu.moreDropdownList;
    this._submenuMoreElement = this._overflowMenu.submenuMoreElement;
    this._submenuMorePanel = this._overflowMenu.submenuMorePanel;
    this._submenuMoreContent = this._overflowMenu.submenuMoreContent;

    this._activateZoomMenus();
    this._paletteManager.attach({ layerEnabled });
    this._attachCanvasDropAndPasteEvents();
    this._attachHistoryOutsideClick();
    this._attachSubmenuWheelEvent();
    this._paletteManager.restore();
  }

  /**
   * Clamp floating palettes within workspace boundaries
   * @private
   */
  _clampPalettes() {
    if (this._paletteManager) {
      this._paletteManager.clamp();
    }
  }

  /**
   * 响应式计算顶部工具栏宽度与溢出折叠
   * @private
   */
  _updateToolbarOverflow() {
    if (this._overflowMenu) {
      this._overflowMenu.updateToolbarOverflow();
    }
  }

  /**
   * 同步下拉菜单中指定项的激活与禁用状态
   * @param {string} menuName - 菜单名称
   * @private
   */
  _syncDropdownItemStatus(menuName) {
    if (this._overflowMenu) {
      this._overflowMenu.syncDropdownItemStatus(menuName);
    }
  }

  /**
   * 响应式计算子菜单栏（options-bar）的溢出并更新“更多”按钮
   * @private
   */
  _updateSubmenuOverflow() {
    if (this._overflowMenu) {
      this._overflowMenu.updateSubmenuOverflow();
    }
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
      const activeEl = document.activeElement;
      const activeTag = activeEl && activeEl.tagName ? activeEl.tagName.toLowerCase() : '';
      if (
        activeTag === 'input' ||
        activeTag === 'textarea' ||
        activeTag === 'select' ||
        (activeEl && activeEl.isContentEditable)
      ) {
        return;
      }
      if (
        activeEl &&
        activeEl !== document.body &&
        activeEl !== document.documentElement &&
        this._editorElement &&
        !this._editorElement.contains(activeEl)
      ) {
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
      const historyPanel = this._historyMenu ? this._historyMenu.panelElement : null;
      if (!historyBtn || !historyBtn.classList.contains('opened')) {
        return;
      }
      const inBtn = historyBtn.contains(event.target);
      const inPanel = historyPanel && historyPanel.contains(event.target);
      if (!inBtn && !inPanel) {
        this._closeHistoryMenu();
      }
    };
    this._onKeyDownForHistory = (event) => {
      if (event.key === 'Escape' || event.keyCode === 27) {
        const historyBtn = this._buttonElements[HISTORY_MENU];
        if (historyBtn && historyBtn.classList.contains('opened')) {
          this._closeHistoryMenu();
        }
      }
    };
    document.addEventListener('click', this._onDocumentClickForHistory);
    document.addEventListener('keydown', this._onKeyDownForHistory);
  }

  /**
   * Close history menu and restore panel element if floated from overflow
   * @private
   */
  _closeHistoryMenu() {
    const historyBtn = this._buttonElements[HISTORY_MENU];
    if (historyBtn) {
      historyBtn.classList.remove('opened');
    }
    const historyPanel = this._historyMenu ? this._historyMenu.panelElement : null;
    if (historyPanel && historyPanel.classList.contains('tie-panel-history-floating')) {
      historyPanel.classList.remove('tie-panel-history-floating');
      if (historyBtn && historyPanel.parentNode !== historyBtn) {
        historyBtn.appendChild(historyPanel);
      }
    }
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

    if (this._overflowMenu) {
      this._overflowMenu.createHelpMoreElement(this._helpMenuBarElement);
    }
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
      fileInput.accept = 'image/*';
      fileInput.className = 'tui-image-editor-load-btn';
      fileInput.setAttribute('title', '');
      btnElement.appendChild(fileInput);
    }
    if (menuName === 'addImage') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.className = 'tui-image-editor-add-image-btn';
      fileInput.accept = 'image/*';
      fileInput.multiple = true;
      fileInput.setAttribute('title', '');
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
    const target = event && event.target;
    const item = target && target.closest ? target.closest(`.${HISTORY_PANEL_CLASS_NAME}`) : null;

    if (item) {
      return;
    }

    const historyButton = this._buttonElements[HISTORY_MENU];
    if (!historyButton) {
      return;
    }
    const isOpening = !historyButton.classList.contains('opened');
    if (!isOpening) {
      this._closeHistoryMenu();

      return;
    }

    historyButton.classList.add('opened');

    const historyPanel = this._historyMenu ? this._historyMenu.panelElement : null;
    const topBar = this._editorElement
      ? this._editorElement.querySelector('.tui-image-editor-top-bar')
      : null;
    if (historyButton.classList.contains('tie-overflow-hidden') && historyPanel && topBar) {
      topBar.appendChild(historyPanel);
      historyPanel.classList.add('tie-panel-history-floating');
    }
  }

  /**
   * Add attribute for menu tooltip
   * @param {HTMLElement} element - menu element
   * @param {string} tooltipName - tooltipName
   * @private
   */
  _addTooltipAttribute(element, tooltipName) {
    const label = this._locale.localize(tooltipName.replace(/^[a-z]/g, ($0) => $0.toUpperCase()));
    const isMac =
      typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform || '');
    const mod = isMac ? '⌘' : 'Ctrl+';
    const shortcutHints = {
      undo: `${mod}Z`,
      redo: isMac ? '⇧⌘Z' : 'Ctrl+Y',
      delete: 'Del',
      zoomIn: `${mod}+`,
      zoomOut: `${mod}-`,
      zoomReset: `${mod}0`,
      hand: 'Space',
    };
    const hint = shortcutHints[tooltipName];
    element.setAttribute('tooltip-content', hint ? `${label} (${hint})` : label);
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
      const { files } = event.target;
      if (files && files.length > 0) {
        for (let i = 0; i < files.length; i += 1) {
          this._actions.main.addImage(files[i]);
        }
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
  _removeUiEvent() {
    this._removeHelpActionEvent();
    this._removeDownloadEvent();
    this._removeLoadEvent();
    this._removeAddImageEvent();
    this._removeMainMenuEvent();

    [this._historyMenu, this._paletteManager, this._overflowMenu].forEach((part) => {
      if (part && part.removeEvent) {
        part.removeEvent();
      } else if (part && part.destroy) {
        part.destroy();
      }
    });

    if (this._canvasDropAndPasteCleanup) {
      this._canvasDropAndPasteCleanup();
      this._canvasDropAndPasteCleanup = null;
    }
    if (this._onDocumentClickForHistory) {
      document.removeEventListener('click', this._onDocumentClickForHistory);
    }
    if (this._onKeyDownForHistory) {
      document.removeEventListener('keydown', this._onKeyDownForHistory);
    }
    if (this._subMenuElement && this._onSubmenuWheel) {
      this._subMenuElement.removeEventListener('wheel', this._onSubmenuWheel);
      this._onSubmenuWheel = null;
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
  _deactivateSubmenu(discardSelection) {
    if (!this.submenu) {
      return;
    }
    if (this._overflowMenu) {
      this._overflowMenu.resetSubmenuMore();
    }
    const currentMenu = this.submenu;
    this._buttonElements[currentMenu].classList.remove('active');
    this._toggleMenuClass(currentMenu, false);
    this._resetSelectionOnDeactivate(discardSelection);
    if (this[currentMenu] && this[currentMenu].changeStandbyMode) {
      this[currentMenu].changeStandbyMode();
    }
  }

  /**
   * Toggle active menu class on main and selected elements
   * @param {string} menuName - menu name
   * @param {boolean} active - active state
   * @private
   */
  _toggleMenuClass(menuName, active) {
    const action = active ? 'add' : 'remove';
    this._mainElement.classList[action](`tui-image-editor-menu-${menuName}`);
    if (this._selectedElement) {
      this._selectedElement.classList[action](`tui-image-editor-menu-${menuName}`);
    }
  }

  /**
   * Reset canvas selection and selectable state when leaving submenu
   * @param {boolean} discardSelection - whether to discard active selection
   * @private
   */
  _resetSelectionOnDeactivate(discardSelection) {
    const mainActions = this._actions && this._actions.main;
    if (!mainActions) {
      return;
    }
    if (discardSelection && mainActions.discardSelection) {
      mainActions.discardSelection();
    }
    if (mainActions.changeSelectableAll) {
      mainActions.changeSelectableAll(true);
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
    const shouldDiscard =
      discardSelection && (isSameMenu || KEEP_SELECTION_MENUS.indexOf(menuName) === -1);
    this._deactivateSubmenu(shouldDiscard);

    if (isSameMenu && toggle) {
      this.submenu = null;
      this._updateActiveToolBadge(null);
      this._persistenceManager.saveActiveMenu(null);
    } else if (this._buttonElements[menuName] && this[menuName]) {
      this._buttonElements[menuName].classList.add('active');
      this._mainElement.classList.add(`tui-image-editor-menu-${menuName}`);
      if (this._selectedElement) {
        this._selectedElement.classList.add(`tui-image-editor-menu-${menuName}`);
      }
      this.submenu = menuName;
      this._updateActiveToolBadge(menuName);
      this[this.submenu].changeStartMode(discardSelection);
      if (['crop', 'resize', 'compress', 'lasso', 'stitch'].indexOf(menuName) === -1) {
        this._persistenceManager.saveActiveMenu(menuName);
      }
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
      const isModalMenu = ['crop', 'resize', 'compress', 'lasso', 'stitch'].indexOf(savedMenu) > -1;
      if (savedMenu && !isModalMenu && this.options.menu.indexOf(savedMenu) > -1) {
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
}

CustomEvents.mixin(Ui);

export default Ui;
