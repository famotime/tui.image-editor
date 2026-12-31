import forEach from 'tui-code-snippet/collection/forEach';
import { cls } from '@/util';
import { HELP_MENU_TITLE_KEYS } from '@/ui/helpMenu';

const CLASS_NAME_ON = 'on';
const MORE_BTN_WIDTH = 34;
const PARTITION_WIDTH = 13;

/**
 * 判断帮助栏元素是否为分隔符
 * @param {HTMLElement} el - DOM 元素
 * @returns {boolean}
 */
function isPartitionElement(el) {
  return (
    el.classList.contains('tie-help-partition') ||
    el.classList.contains('tui-image-editor-help-partition')
  );
}

const cachedHelpWidths = new WeakMap();

/**
 * 计算帮助栏单个元素的显示宽度（首次可见时缓存真实宽度，避免隐藏态抖动）
 * @param {HTMLElement} el - DOM 元素
 * @returns {number}
 */
function getHelpItemWidth(el) {
  if (isPartitionElement(el)) {
    return PARTITION_WIDTH;
  }
  const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (rect && rect.width > 0) {
    const measured = rect.width + 4;
    cachedHelpWidths.set(el, measured);

    return measured;
  }
  if (el.offsetWidth > 0) {
    const measured = el.offsetWidth + 4;
    cachedHelpWidths.set(el, measured);

    return measured;
  }

  return cachedHelpWidths.get(el) || MORE_BTN_WIDTH;
}

/**
 * 读取按钮状态
 * @param {HTMLElement} el - 按钮元素
 * @returns {{isEnabled: boolean, isActive: boolean}}
 */
function readButtonStatus(el) {
  return {
    isEnabled: el.classList.contains('enabled'),
    isActive: el.classList.contains('active') || el.classList.contains(CLASS_NAME_ON),
  };
}

/**
 * 提取子菜单溢出项的展示标题
 * @param {HTMLElement} el - 子菜单项元素
 * @returns {string}
 */
function extractSubmenuItemLabel(el) {
  const textEl = el.querySelector && el.querySelector('.tui-filter-chip-text, label, span');
  const rawText = (textEl && textEl.textContent) || el.textContent || '';
  const trimmed = rawText.trim();

  return trimmed || el.getAttribute('tooltip-content') || el.getAttribute('title') || '';
}

/**
 * 判断元素是否可见
 * @param {HTMLElement} el - DOM 元素
 * @returns {boolean}
 */
function isElementVisible(el) {
  return Boolean(el.offsetParent || el.offsetWidth !== 0 || el.offsetHeight !== 0);
}

/**
 * 工具栏与子菜单溢出折叠管理器
 * @class
 */
class OverflowMenu {
  /**
   * @param {Object} options - 配置项
   *   @param {Object} options.locale - 本地化实例
   *   @param {Object} options.actions - 动作集合
   *   @param {Function} options.getSubmenu - 获取当前激活子菜单名称
   *   @param {Function} options.onToggleHistory - 切换历史菜单回调
   */
  constructor({ locale, actions, getSubmenu, onToggleHistory }) {
    this._locale = locale;
    this._actions = actions;
    this._getSubmenu = getSubmenu;
    this._onToggleHistory = onToggleHistory;
    this._cleanups = [];

    this.moreMenuElement = null;
    this.moreDropdownPanel = null;
    this.moreDropdownList = null;
    this.submenuMoreElement = null;
    this.submenuMorePanel = null;
    this.submenuMoreContent = null;
  }

  /**
   * 创建顶部帮助栏“更多”按钮与下拉容器
   * @param {HTMLElement} helpMenuBarElement - 帮助栏列表元素
   */
  createHelpMoreElement(helpMenuBarElement) {
    const moreLi = document.createElement('li');
    moreLi.className = `${cls('item')} tie-btn-more-menu`;
    moreLi.setAttribute('tooltip-content', this._locale.localize('More'));
    moreLi.innerHTML = `
      <svg class="svg_ic-menu" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </svg>
      <div class="tie-more-dropdown-panel">
        <ul class="tie-more-dropdown-list"></ul>
      </div>
    `;
    helpMenuBarElement.appendChild(moreLi);

    this.moreMenuElement = moreLi;
    this.moreDropdownPanel = moreLi.querySelector('.tie-more-dropdown-panel');
    this.moreDropdownList = moreLi.querySelector('.tie-more-dropdown-list');
  }

  /**
   * 初始化顶部帮助栏与子菜单溢出交互
   * @param {Object} params - DOM 与按钮引用
   */
  init({ helpMenuBarElement, subMenuElement, selectedElement, buttonElements }) {
    this._helpMenuBarElement = helpMenuBarElement;
    this._subMenuElement = subMenuElement;
    this._selectedElement = selectedElement;
    this._buttonElements = buttonElements;

    this._initSubmenuMoreElement();
    this._initToolbarOverflow();
  }

  /**
   * 绑定元素外部点击收起下拉面板事件
   * @param {HTMLElement} container - 下拉容器
   * @private
   */
  _bindOutsideClick(container) {
    const onDocClick = (event) => {
      if (!container || !container.classList.contains('opened')) {
        return;
      }
      if (!container.contains(event.target)) {
        container.classList.remove('opened');
      }
    };
    const onDocKeyDown = (event) => {
      if (
        (event.key === 'Escape' || event.keyCode === 27) &&
        container &&
        container.classList.contains('opened')
      ) {
        container.classList.remove('opened');
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onDocKeyDown);
    this._cleanups.push(() => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKeyDown);
    });
  }

  /**
   * 初始化帮助栏溢出监听与下拉代理
   * @private
   */
  _initToolbarOverflow() {
    if (!this._helpMenuBarElement || !this.moreMenuElement) {
      return;
    }

    const onMoreBtnClick = (event) => {
      const insideDropdown =
        event.target.closest &&
        (event.target.closest('.tie-more-dropdown-item') ||
          event.target.closest('.tie-more-dropdown-panel'));
      if (insideDropdown) {
        return;
      }
      event.stopPropagation();
      if (this.moreMenuElement.classList.toggle('opened')) {
        this.syncAllDropdownItemsStatus();
      }
    };

    const onMoreDropdownClick = (event) => {
      const dropdownItem = event.target.closest && event.target.closest('.tie-more-dropdown-item');
      if (!dropdownItem || dropdownItem.classList.contains('disabled')) {
        return;
      }
      const menuName = dropdownItem.getAttribute('data-menu-name');
      this.moreMenuElement.classList.remove('opened');
      this._triggerOriginalMenuAction(menuName, event);
    };

    this.moreMenuElement.addEventListener('click', onMoreBtnClick);
    this.moreDropdownList.addEventListener('click', onMoreDropdownClick);
    this._cleanups.push(() => {
      this.moreMenuElement.removeEventListener('click', onMoreBtnClick);
      this.moreDropdownList.removeEventListener('click', onMoreDropdownClick);
    });
    this._bindOutsideClick(this.moreMenuElement);
    this._bindOverflowResizeObserver();
    this.updateToolbarOverflow();
  }

  /**
   * 绑定响应式尺寸监听
   * @private
   */
  _bindOverflowResizeObserver() {
    const onResize = () => this.updateToolbarOverflow();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(onResize);
      const parent = this._helpMenuBarElement.parentElement || this._helpMenuBarElement;
      observer.observe(parent);
      if (this._subMenuElement) {
        observer.observe(this._subMenuElement);
      }
      this._cleanups.push(() => observer.disconnect());
    } else {
      window.addEventListener('resize', onResize);
      this._cleanups.push(() => window.removeEventListener('resize', onResize));
    }
  }

  /**
   * 触发原工具栏按钮的对应交互动作
   * @param {string} menuName - 菜单名称
   * @param {Event} [event] - 交互事件
   * @private
   */
  _triggerOriginalMenuAction(menuName, event) {
    if (!menuName) {
      return;
    }
    if (menuName === 'load') {
      this._triggerLoadAction();

      return;
    }
    if (menuName === 'addImage') {
      this._triggerAddImageAction();

      return;
    }
    if (menuName === 'download') {
      this._triggerDownloadAction();

      return;
    }
    if (menuName === 'history') {
      this._onToggleHistory(event || {});

      return;
    }
    const origBtn = this._buttonElements[menuName];
    if (origBtn) {
      origBtn.click();
    }
  }

  /**
   * 触发加载文件按钮
   * @private
   */
  _triggerLoadAction() {
    const fileInput =
      this._buttonElements.load && this._buttonElements.load[0]
        ? this._buttonElements.load[0]
        : this._helpMenuBarElement.querySelector('input.tui-image-editor-load-btn');
    if (fileInput) {
      fileInput.click();
    }
  }

  /**
   * 触发添加图片文件按钮
   * @private
   */
  _triggerAddImageAction() {
    const fileInput =
      this._buttonElements.addImage && this._buttonElements.addImage[0]
        ? this._buttonElements.addImage[0]
        : this._helpMenuBarElement.querySelector('input.tui-image-editor-add-image-btn');
    if (fileInput) {
      fileInput.click();
    }
  }

  /**
   * 触发下载动作
   * @private
   */
  _triggerDownloadAction() {
    if (this._actions && this._actions.main && this._actions.main.download) {
      this._actions.main.download();

      return;
    }
    const downloadBtn = this._helpMenuBarElement.querySelector('.tui-image-editor-download-btn');
    if (downloadBtn) {
      downloadBtn.click();
    }
  }

  /**
   * 计算溢出的分割下标
   * @param {Array.<HTMLElement>} items - 工具项列表
   * @param {Array.<number>} widths - 对应宽度数组
   * @param {number} containerWidth - 容器可用宽度
   * @returns {number}
   * @private
   */
  _calcSplitIndex(items, widths, containerWidth) {
    const availableWidth = containerWidth - MORE_BTN_WIDTH;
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

    if (splitIndex > 0 && isPartitionElement(items[splitIndex - 1])) {
      splitIndex -= 1;
    }

    return splitIndex;
  }

  /**
   * 响应式计算顶部工具栏宽度与溢出折叠
   */
  updateToolbarOverflow() {
    if (!this._helpMenuBarElement || !this.moreMenuElement) {
      return;
    }
    const parent = this._helpMenuBarElement.parentElement;
    const containerWidth = parent ? parent.offsetWidth : this._helpMenuBarElement.offsetWidth;
    if (!containerWidth || containerWidth <= 0) {
      return;
    }

    const items = Array.prototype.filter.call(
      this._helpMenuBarElement.children,
      (el) => el !== this.moreMenuElement
    );
    const widths = items.map(getHelpItemWidth);
    const totalWidth = widths.reduce((sum, w) => sum + w, 0);

    if (totalWidth <= containerWidth) {
      forEach(items, (el) => el.classList.remove('tie-overflow-hidden'));
      this.moreMenuElement.style.display = 'none';
      this.moreMenuElement.classList.remove('opened');
      this.moreDropdownList.innerHTML = '';
      this.updateSubmenuOverflow();

      return;
    }

    const splitIndex = this._calcSplitIndex(items, widths, containerWidth);
    items.forEach((el, idx) => {
      el.classList[idx < splitIndex ? 'remove' : 'add']('tie-overflow-hidden');
    });

    this.moreMenuElement.style.display = 'inline-flex';
    this._renderMoreDropdown(items.slice(splitIndex));
    this.updateSubmenuOverflow();
  }

  /**
   * 渲染顶部工具栏溢出下拉项
   * @param {Array.<HTMLElement>} overflowItems - 被折叠的元素数组
   * @private
   */
  _renderMoreDropdown(overflowItems) {
    if (!this.moreDropdownList) {
      return;
    }
    this.moreDropdownList.innerHTML = '';
    let prevWasPartition = true;

    forEach(overflowItems, (item) => {
      if (isPartitionElement(item)) {
        if (!prevWasPartition) {
          const partLi = document.createElement('li');
          partLi.className = 'tie-more-dropdown-partition';
          this.moreDropdownList.appendChild(partLi);
          prevWasPartition = true;
        }

        return;
      }

      const dropdownItem = this._createHelpDropdownItem(item);
      if (dropdownItem) {
        prevWasPartition = false;
        this.moreDropdownList.appendChild(dropdownItem);
      }
    });

    const { lastElementChild: lastChild } = this.moreDropdownList;
    if (lastChild && lastChild.classList.contains('tie-more-dropdown-partition')) {
      this.moreDropdownList.removeChild(lastChild);
    }
  }

  /**
   * 构建单个帮助下拉项 DOM
   * @param {HTMLElement} item - 原始按钮元素
   * @returns {HTMLElement|null}
   * @private
   */
  _createHelpDropdownItem(item) {
    const match = item.className.match(/tie-btn-([a-zA-Z0-9]+)/);
    const menuName = match ? match[1] : '';
    if (!menuName) {
      return null;
    }

    const titleKey = HELP_MENU_TITLE_KEYS[menuName] || menuName;
    let title = this._locale.localize(titleKey) || item.getAttribute('tooltip-content') || menuName;
    if (menuName === 'zoomReset') {
      const zoomText = (item.textContent || '').trim();
      if (zoomText) {
        title = `${title} (${zoomText})`;
      }
    }
    const svg = item.querySelector('svg');
    const iconHtml = svg ? svg.outerHTML : '';
    const { isEnabled, isActive } = readButtonStatus(item);

    const dropdownItem = document.createElement('li');
    dropdownItem.className = `tie-more-dropdown-item help ${isActive ? 'active' : ''} ${
      isEnabled ? 'enabled' : 'disabled'
    }`;
    dropdownItem.setAttribute('data-menu-name', menuName);
    dropdownItem.innerHTML = `${iconHtml}<span>${title}</span>`;

    return dropdownItem;
  }

  /**
   * 同步下拉菜单中指定项的激活与禁用状态
   * @param {string} menuName - 菜单名称
   */
  syncDropdownItemStatus(menuName) {
    if (!this.moreDropdownList || !this._buttonElements) {
      return;
    }
    const origBtn = this._buttonElements[menuName];
    const dropdownItem = this.moreDropdownList.querySelector(`[data-menu-name="${menuName}"]`);
    if (!origBtn || !dropdownItem) {
      return;
    }
    const { isEnabled, isActive } = readButtonStatus(origBtn);

    dropdownItem.classList[isEnabled ? 'remove' : 'add']('disabled');
    dropdownItem.classList[isEnabled ? 'add' : 'remove']('enabled');
    dropdownItem.classList[isActive ? 'add' : 'remove']('active');
  }

  /**
   * 全量同步下拉菜单中所有项的激活与禁用状态
   */
  syncAllDropdownItemsStatus() {
    if (!this.moreDropdownList) {
      return;
    }
    const items = this.moreDropdownList.querySelectorAll('.tie-more-dropdown-item');
    forEach(items, (dropdownItem) => {
      const menuName = dropdownItem.getAttribute('data-menu-name');
      if (menuName && this._buttonElements[menuName]) {
        this.syncDropdownItemStatus(menuName);
      }
    });
  }

  /**
   * 创建并挂载子菜单栏“更多”按钮与下拉面板
   * @private
   */
  _initSubmenuMoreElement() {
    if (!this._subMenuElement || !this._selectedElement) {
      return;
    }
    const moreWrap = document.createElement('div');
    moreWrap.className = 'tie-submenu-more-wrap';
    moreWrap.innerHTML = `
      <button type="button" class="tie-submenu-more-btn" title="${this._locale.localize(
        'More'
      )}" aria-label="${this._locale.localize('More')}">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="5" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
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

    this.submenuMoreElement = moreWrap;
    this.submenuMorePanel = moreWrap.querySelector('.tie-submenu-more-panel');
    this.submenuMoreContent = moreWrap.querySelector('.tie-submenu-more-content');

    const onSubmenuMoreBtnClick = (event) => {
      if (event.target.closest && event.target.closest('.tie-submenu-more-panel')) {
        return;
      }
      event.stopPropagation();
      this.submenuMoreElement.classList.toggle('opened');
    };
    const onSubMenuContentClick = () => {
      setTimeout(() => this.updateSubmenuOverflow(), 50);
    };

    this.submenuMoreElement.addEventListener('click', onSubmenuMoreBtnClick);
    this._subMenuElement.addEventListener('click', onSubMenuContentClick);
    this._cleanups.push(() => {
      this.submenuMoreElement.removeEventListener('click', onSubmenuMoreBtnClick);
      this._subMenuElement.removeEventListener('click', onSubMenuContentClick);
    });
    this._bindOutsideClick(this.submenuMoreElement);
  }

  /**
   * 收集当前子菜单中真正被容器右边界截断的可见操作项
   * @param {HTMLElement} currentSubmenuEl - 当前激活的子菜单 DOM 元素
   * @returns {Array.<HTMLElement>}
   * @private
   */
  _collectSubmenuOverflowItems(currentSubmenuEl) {
    if (!this._subMenuElement || !currentSubmenuEl) {
      return [];
    }
    const rightBoundary = this._subMenuElement.getBoundingClientRect().right - 28;
    const candidates = currentSubmenuEl.querySelectorAll(
      '.tui-filter-chip, .tui-image-editor-button'
    );
    const overflowItems = [];

    forEach(candidates, (el) => {
      if (this._isOverflowCandidate(el, rightBoundary)) {
        overflowItems.push(el);
      }
    });

    return overflowItems;
  }

  /**
   * 判断子菜单候选按钮是否可见且溢出容器右边界
   * @param {HTMLElement} el - 候选元素
   * @param {number} rightBoundary - 容器右边界坐标
   * @returns {boolean}
   * @private
   */
  _isOverflowCandidate(el, rightBoundary) {
    const inCategorySegment = el.closest && el.closest('.tie-filter-category-segment');
    if (inCategorySegment || !isElementVisible(el)) {
      return false;
    }
    const itemRect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;

    return Boolean(itemRect && itemRect.width > 0 && itemRect.right > rightBoundary);
  }

  /**
   * 重置并隐藏子菜单“更多”面板
   */
  resetSubmenuMore() {
    if (!this.submenuMoreElement) {
      return;
    }
    this.submenuMoreElement.classList.remove('opened');
    this.submenuMoreElement.style.display = 'none';
    if (this.submenuMoreContent) {
      this.submenuMoreContent.innerHTML = '';
    }
  }

  /**
   * 响应式计算子菜单栏溢出并更新“更多”按钮
   */
  updateSubmenuOverflow() {
    if (!this._subMenuElement || !this.submenuMoreElement) {
      return;
    }
    const submenu = this._getSubmenu();
    const currentSubmenuEl = submenu
      ? this._subMenuElement.querySelector(`.tui-image-editor-menu-${submenu}`)
      : null;
    const overflowItems = currentSubmenuEl
      ? this._collectSubmenuOverflowItems(currentSubmenuEl)
      : [];

    if (overflowItems.length === 0) {
      this.resetSubmenuMore();

      return;
    }

    this.submenuMoreElement.style.display = 'inline-flex';
    this._renderSubmenuMoreDropdown(overflowItems);
  }

  /**
   * 渲染子菜单溢出下拉列表
   * @param {Array.<HTMLElement>} overflowItems - 被截断的元素数组
   * @private
   */
  _renderSubmenuMoreDropdown(overflowItems) {
    if (!this.submenuMoreContent) {
      return;
    }
    this.submenuMoreContent.innerHTML = '';

    forEach(overflowItems, (el) => {
      const labelText = extractSubmenuItemLabel(el);
      if (!labelText) {
        return;
      }
      const dropItem = this._createSubmenuDropItem(el, labelText);
      this.submenuMoreContent.appendChild(dropItem);
    });
  }

  /**
   * 创建单个子菜单溢出下拉项
   * @param {HTMLElement} sourceEl - 原始菜单项元素
   * @param {string} labelText - 展示文案
   * @returns {HTMLElement}
   * @private
   */
  _createSubmenuDropItem(sourceEl, labelText) {
    const isInputChecked = sourceEl.querySelector && sourceEl.querySelector('input:checked');
    const isActive = Boolean(isInputChecked || sourceEl.classList.contains('active'));

    const dropItem = document.createElement('div');
    dropItem.className = `tie-submenu-more-item ${isActive ? 'active' : ''}`;
    dropItem.textContent = labelText;

    dropItem.addEventListener('click', (event) => {
      event.stopPropagation();
      this.submenuMoreElement.classList.remove('opened');

      const input =
        sourceEl.querySelector && sourceEl.querySelector('input[type="checkbox"], button');
      if (input) {
        input.click();
      } else {
        sourceEl.click();
      }

      if (sourceEl.scrollIntoView) {
        sourceEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    return dropItem;
  }

  /**
   * 销毁溢出菜单实例并移除所有事件监听
   */
  destroy() {
    this._cleanups.forEach((fn) => fn());
    this._cleanups = [];
    this.moreMenuElement = null;
    this.moreDropdownPanel = null;
    this.moreDropdownList = null;
    this.submenuMoreElement = null;
    this.submenuMorePanel = null;
    this.submenuMoreContent = null;
    this._helpMenuBarElement = null;
    this._subMenuElement = null;
    this._selectedElement = null;
    this._buttonElements = null;
    this._actions = null;
  }
}

export default OverflowMenu;
