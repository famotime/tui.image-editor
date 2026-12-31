import { layerIcons } from '@/ui/icons/layerIcons';

/**
 * 从鼠标或触摸事件中提取指针坐标
 * @param {MouseEvent|TouchEvent} event - 交互事件
 * @returns {{x: number, y: number}|null} 指针坐标，无法提取时返回 null
 */
function getPointerPos(event) {
  const source = event.touches && event.touches[0] ? event.touches[0] : event;
  if (typeof source.clientX !== 'number' || typeof source.clientY !== 'number') {
    return null;
  }

  return { x: source.clientX, y: source.clientY };
}

/**
 * 计算容器内受限的面板坐标
 * @param {HTMLElement} palette - 面板元素
 * @param {HTMLElement} workspace - 工作区容器
 * @param {number} left - 目标 left
 * @param {number} top - 目标 top
 * @returns {{left: number, top: number}} 钳制后的坐标
 */
function clampPosition(palette, workspace, left, top) {
  const hasSize = workspace && workspace.clientWidth && workspace.clientHeight;
  const maxLeft = hasSize ? Math.max(0, workspace.clientWidth - palette.offsetWidth) : 99999;
  const maxTop = hasSize ? Math.max(0, workspace.clientHeight - palette.offsetHeight) : 99999;

  return {
    left: Math.max(0, Math.min(maxLeft, left)),
    top: Math.max(0, Math.min(maxTop, top)),
  };
}

/**
 * 应用面板绝对坐标样式
 * @param {HTMLElement} palette - 面板元素
 * @param {number} left - 左侧偏移
 * @param {number} top - 顶部偏移
 */
function applyPalettePosition(palette, left, top) {
  palette.style.setProperty('left', `${left}px`, 'important');
  palette.style.setProperty('top', `${top}px`, 'important');
  palette.style.setProperty('right', 'auto', 'important');
  palette.style.setProperty('bottom', 'auto', 'important');
}

/**
 * 浮动面板管理器（统一负责左侧工具栏与右侧图层面板的拖拽、折叠、限位与持久化恢复）
 * @class
 */
class PaletteManager {
  /**
   * @param {Object} options - 初始化配置
   *   @param {HTMLElement} options.rootElement - 编辑器根元素
   *   @param {Object} options.locale - 本地化实例
   *   @param {Object} options.persistenceManager - 持久化管理器
   *   @param {Function} [options.onResize] - 折叠切换后触发布局调整回调
   */
  constructor({ rootElement, locale, persistenceManager, onResize }) {
    this._rootElement = rootElement;
    this._locale = locale;
    this._persistence = persistenceManager;
    this._onResize = onResize;
    this._cleanups = [];
    this._configs = this._createConfigs();
  }

  /**
   * 构建左右面板描述配置
   * @returns {Object} 面板配置映射
   * @private
   */
  _createConfigs() {
    return {
      left: {
        selector: '.tui-image-editor-left-palette',
        getCollapsedTarget: () => this._rootElement,
        collapsedClasses: ['palette-collapsed', 'tui-image-editor-palette-collapsed'],
        expandKey: 'Expand',
        expandFallback: '展开工具',
        removeTitleOnToggle: true,
        getState: () => this._persistence.getToolbarState(),
        saveCollapsed: (collapsed) => this._persistence.saveToolbarCollapsed(collapsed),
        savePosition: (pos) => this._persistence.saveToolbarPosition(pos),
      },
      right: {
        selector: '.tui-image-editor-right-palette',
        getCollapsedTarget: (palette) => palette,
        collapsedClasses: ['palette-collapsed'],
        expandKey: 'Expand Layers',
        expandFallback: '展开图层',
        removeTitleOnToggle: false,
        getState: () => this._persistence.getLayerState(),
        saveCollapsed: (collapsed) => this._persistence.saveLayerCollapsed(collapsed),
        savePosition: (pos) => this._persistence.saveLayerPosition(pos),
      },
    };
  }

  /**
   * 本地化文案读取
   * @param {string} key - 文案键
   * @param {string} fallback - 兜底文案
   * @returns {string}
   * @private
   */
  _localize(key, fallback) {
    return (this._locale && this._locale.localize(key)) || fallback;
  }

  /**
   * 绑定浮动面板折叠与拖拽事件
   * @param {Object} options - 绑定选项
   *   @param {boolean} options.layerEnabled - 是否启用图层面板
   */
  attach({ layerEnabled }) {
    this._attachPalette('left');
    if (layerEnabled) {
      this._attachPalette('right');
    }
  }

  /**
   * 绑定单个面板事件
   * @param {string} kind - 'left' | 'right'
   * @private
   */
  _attachPalette(kind) {
    const config = this._configs[kind];
    const palette = this._rootElement.querySelector(config.selector);
    if (!palette) {
      return;
    }

    this._attachToggle(palette, config);
    this._attachDrag(palette, config);
  }

  /**
   * 更新折叠按钮图标与提示文本
   * @param {HTMLElement} toggleBtn - 折叠按钮
   * @param {boolean} collapsed - 是否折叠
   * @param {Object} config - 面板配置
   * @private
   */
  _updateToggleButton(toggleBtn, collapsed, { expandKey, expandFallback }) {
    if (!toggleBtn) {
      return;
    }
    const collapseText = this._localize('Collapse', '折叠');
    const expandText = this._localize(expandKey || 'Expand', expandFallback);

    toggleBtn.innerHTML = collapsed ? layerIcons.chevronDown : layerIcons.chevronUp;
    toggleBtn.setAttribute('tooltip-content', collapsed ? expandText : collapseText);
  }

  /**
   * 设置面板折叠状态
   * @param {string} kind - 'left' | 'right'
   * @param {boolean} collapsed - 是否折叠
   */
  setCollapsed(kind, collapsed) {
    const config = this._configs[kind];
    const palette = this._rootElement.querySelector(config.selector);
    if (!palette) {
      return;
    }
    const target = config.getCollapsedTarget(palette);
    const toggleBtn = palette.querySelector('.tui-image-editor-palette-toggle-btn');

    config.collapsedClasses.forEach((clsName) => {
      target.classList[collapsed ? 'add' : 'remove'](clsName);
    });
    this._updateToggleButton(toggleBtn, collapsed, config);
  }

  /**
   * 绑定面板折叠按钮点击事件
   * @param {HTMLElement} palette - 面板元素
   * @param {Object} config - 面板配置
   * @private
   */
  _attachToggle(palette, config) {
    const toggleBtn = palette.querySelector('.tui-image-editor-palette-toggle-btn');
    if (!toggleBtn) {
      return;
    }

    const target = config.getCollapsedTarget(palette);
    const onToggle = (event) => {
      if (event) {
        event.stopPropagation();
      }
      const isCollapsed = !target.classList.contains('palette-collapsed');
      config.collapsedClasses.forEach((clsName) => {
        target.classList[isCollapsed ? 'add' : 'remove'](clsName);
      });
      if (config.removeTitleOnToggle) {
        toggleBtn.removeAttribute('title');
      }
      this._updateToggleButton(toggleBtn, isCollapsed, config);
      config.saveCollapsed(isCollapsed);
      if (this._onResize) {
        this._onResize();
      }
    };

    toggleBtn.addEventListener('click', onToggle);
    this._cleanups.push(() => toggleBtn.removeEventListener('click', onToggle));
  }

  /**
   * 绑定面板标题栏拖拽事件
   * @param {HTMLElement} palette - 面板元素
   * @param {Object} config - 面板配置
   * @private
   */
  _attachDrag(palette, config) {
    const header = palette.querySelector('.tui-image-editor-palette-header');
    if (!header) {
      return;
    }

    const dragState = { active: false, startX: 0, startY: 0, startLeft: 0, startTop: 0 };

    const onPointerMove = (e) => {
      if (!dragState.active) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
      const pos = getPointerPos(e);
      if (!pos) {
        return;
      }

      const workspace = palette.closest('.tui-image-editor-workspace') || this._rootElement;
      const nextPos = clampPosition(
        palette,
        workspace,
        dragState.startLeft + (pos.x - dragState.startX),
        dragState.startTop + (pos.y - dragState.startY)
      );
      applyPalettePosition(palette, nextPos.left, nextPos.top);
    };

    const unbindMoveListeners = () => {
      document.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchmove', onPointerMove);
      document.removeEventListener('touchend', onPointerUp);
      document.removeEventListener('touchcancel', onPointerUp);
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', onPointerUp);
      }
      if (document.body) {
        document.body.style.userSelect = '';
      }
    };

    function onPointerUp() {
      if (!dragState.active) {
        return;
      }
      dragState.active = false;
      header.style.cursor = 'grab';
      unbindMoveListeners();
      config.savePosition({ left: palette.offsetLeft, top: palette.offsetTop });
    }

    const onPointerDown = (e) => {
      if (this._shouldIgnoreDragStart(e.target)) {
        return;
      }
      const pos = getPointerPos(e);
      if (!pos) {
        return;
      }

      dragState.active = true;
      dragState.startX = pos.x;
      dragState.startY = pos.y;
      dragState.startLeft = palette.offsetLeft;
      dragState.startTop = palette.offsetTop;
      header.style.cursor = 'grabbing';
      if (document.body) {
        document.body.style.userSelect = 'none';
      }

      document.addEventListener('mousemove', onPointerMove);
      document.addEventListener('mouseup', onPointerUp);
      document.addEventListener('touchmove', onPointerMove, { passive: false });
      document.addEventListener('touchend', onPointerUp);
      document.addEventListener('touchcancel', onPointerUp);
      if (typeof window !== 'undefined') {
        window.addEventListener('blur', onPointerUp);
      }
    };

    const onHeaderDblClick = (e) => {
      if (this._shouldIgnoreDragStart(e.target)) {
        return;
      }
      const toggleBtn = palette.querySelector('.tui-image-editor-palette-toggle-btn');
      if (toggleBtn) {
        toggleBtn.click();
      }
    };

    header.addEventListener('mousedown', onPointerDown);
    header.addEventListener('touchstart', onPointerDown, { passive: true });
    header.addEventListener('dblclick', onHeaderDblClick);
    this._cleanups.push(() => {
      header.removeEventListener('mousedown', onPointerDown);
      header.removeEventListener('touchstart', onPointerDown);
      header.removeEventListener('dblclick', onHeaderDblClick);
      unbindMoveListeners();
    });
  }

  /**
   * 判断是否应忽略拖拽起始（如点击折叠按钮或交互控件）
   * @param {HTMLElement} target - 事件目标元素
   * @returns {boolean}
   * @private
   */
  _shouldIgnoreDragStart(target) {
    return Boolean(
      target &&
        target.closest &&
        target.closest('button, input, select, a, .tui-image-editor-palette-toggle-btn')
    );
  }

  /**
   * 从持久化状态恢复左右面板位置与折叠状态
   */
  restore() {
    ['left', 'right'].forEach((kind) => {
      const config = this._configs[kind];
      const palette = this._rootElement.querySelector(config.selector);
      const state = config.getState();

      if (!palette || !state) {
        return;
      }
      if (state.position && typeof state.position.left === 'number') {
        applyPalettePosition(palette, state.position.left, state.position.top);
      }
      if (state.collapsed) {
        this.setCollapsed(kind, true);
      }
    });
    this.clamp();
  }

  /**
   * 将左右面板位置限制在工作区可视范围内
   */
  clamp() {
    if (!this._rootElement) {
      return;
    }
    const workspace =
      this._rootElement.querySelector('.tui-image-editor-workspace') || this._rootElement;
    if (!workspace || !workspace.clientWidth || !workspace.clientHeight) {
      return;
    }

    ['left', 'right'].forEach((kind) => {
      const palette = this._rootElement.querySelector(this._configs[kind].selector);
      this._clampSinglePalette(palette, workspace);
    });
  }

  /**
   * 钳制单个面板到工作区范围
   * @param {HTMLElement|null} palette - 面板元素
   * @param {HTMLElement} workspace - 工作区元素
   * @private
   */
  _clampSinglePalette(palette, workspace) {
    const leftVal = palette && palette.style.left ? parseInt(palette.style.left, 10) : NaN;
    const topVal = palette && palette.style.top ? parseInt(palette.style.top, 10) : NaN;
    if (isNaN(leftVal) || isNaN(topVal)) {
      return;
    }

    const clamped = clampPosition(palette, workspace, leftVal, topVal);
    if (clamped.left !== leftVal || clamped.top !== topVal) {
      palette.style.setProperty('left', `${clamped.left}px`, 'important');
      palette.style.setProperty('top', `${clamped.top}px`, 'important');
    }
  }

  /**
   * 解绑所有面板监听器并清理引用
   */
  destroy() {
    this._cleanups.forEach((fn) => fn());
    this._cleanups = [];
    this._rootElement = null;
    this._locale = null;
    this._persistence = null;
    this._onResize = null;
  }
}

export default PaletteManager;
