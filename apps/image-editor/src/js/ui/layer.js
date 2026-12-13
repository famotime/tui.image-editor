import templateHtml from '@/ui/template/submenu/layer';
import { isNil, stamp } from '@/util';
import { layerIcons, getLayerTypeIcon } from '@/ui/icons/layerIcons';

/**
 * Get or assign unique id of a fabric object
 * @param {fabric.Object} obj - Fabric object
 * @returns {string|null}
 */
function getObjectId(obj) {
  if (!obj) {
    return null;
  }
  if (!isNil(obj.id)) {
    return String(obj.id);
  }
  if (!isNil(obj.__fe_id)) {
    obj.id = obj.__fe_id;

    return String(obj.id);
  }
  obj.id = stamp(obj);

  return String(obj.id);
}

const LAYER_LABEL_PREFIX_MAP = {
  image: 'Image',
  rect: 'Rectangle',
  circle: 'Circle',
  triangle: 'Triangle',
  icon: 'Icon',
};

/**
 * Filter manageable layers (excluding cropzone, resizezone, freehand brush paths, etc.)
 * @param {fabric.Object} obj - Fabric object
 * @returns {boolean}
 */
function isManageableLayer(obj) {
  if (!obj || obj.isCropzone || obj.isResizezone || obj.isCompresszone) {
    return false;
  }

  return obj.type !== 'path' || Boolean(obj.isIcon);
}

/**
 * Build HTML string for a single manageable layer item
 * @param {Object} params - Item render data
 * @returns {string}
 */
function buildLayerItemHtml({ obj, id, label, isActive, localize }) {
  const isVisible = obj.visible !== false;
  const isLocked = obj.selectable === false;
  const stateClasses = [
    isActive ? 'active' : '',
    isLocked ? 'locked' : '',
    !isVisible ? 'hidden' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const dragTitle = localize('Drag to reorder', '拖拽排序');
  const visTitle = isVisible ? localize('Hide', '隐藏') : localize('Show', '显示');
  const lockTitle = isLocked ? localize('Unlock', '解锁') : localize('Lock', '锁定');
  const delTitle = localize('Delete', '删除');

  return `
        <li class="tie-layer-item ${stateClasses}" data-id="${id}" draggable="true">
          <div class="tie-layer-item-drag-handle" title="${dragTitle}">${
    layerIcons.gripVertical
  }</div>
          <button type="button" class="tie-layer-item-vis-btn" title="${visTitle}">
            ${isVisible ? layerIcons.eye : layerIcons.eyeOff}
          </button>
          <div class="tie-layer-item-type-icon">${getLayerTypeIcon(obj.type)}</div>
          <span class="tie-layer-item-name" title="${label}">${label}</span>
          <button type="button" class="tie-layer-item-lock-btn" title="${lockTitle}">
            ${isLocked ? layerIcons.lock : layerIcons.unlock}
          </button>
          <button type="button" class="tie-layer-item-del-btn" title="${delTitle}">${
    layerIcons.close
  }</button>
        </li>
      `;
}

/**
 * Build HTML string for the canvas background image layer item
 * @param {fabric.Image} bgImage - Background image object
 * @param {string} bgLabel - Localized background label
 * @param {Function} localize - Localization helper
 * @returns {string}
 */
function buildBackgroundItemHtml(bgImage, bgLabel, localize) {
  const isVisible = bgImage.visible !== false;
  const visTitle = isVisible ? localize('Hide', '隐藏') : localize('Show', '显示');
  const unlockBgTitle = localize('Click to unlock as normal layer', '点击解锁为普通图层');
  const delBgTitle = localize('Background cannot be deleted', '底图不可删除');

  return `
        <li class="tie-layer-item tie-layer-bg-item ${
          !isVisible ? 'hidden' : ''
        }" data-id="background">
          <div class="tie-layer-item-drag-handle disabled">${layerIcons.gripVertical}</div>
          <button type="button" class="tie-layer-item-vis-btn" title="${visTitle}">
            ${isVisible ? layerIcons.eye : layerIcons.eyeOff}
          </button>
          <div class="tie-layer-item-type-icon">${layerIcons.typeBackground}</div>
          <span class="tie-layer-item-name" title="${bgLabel}">${bgLabel}</span>
          <button type="button" class="tie-layer-item-lock-btn" title="${unlockBgTitle}">${
    layerIcons.lock
  }</button>
          <button type="button" class="tie-layer-item-del-btn disabled" title="${delBgTitle}">${
    layerIcons.close
  }</button>
        </li>
      `;
}

/**
 * Layer Management UI Component
 * @class
 */
class Layer {
  /**
   * @param {HTMLElement} paletteElement - Right palette container
   * @param {Object} options - UI options
   * @param {Object} actions - Layer actions
   */
  constructor(paletteElement, { locale, theme }, actions) {
    this.paletteElement = paletteElement;
    this.locale = locale;
    this.theme = theme;
    this.actions = actions;
    this._domCleanups = [];
    this._lastRenderedHtml = null;

    this.container = paletteElement.querySelector('.tui-image-editor-layer-body');
    if (this.container) {
      this.container.innerHTML = templateHtml({ locale });
      this._initElements();
      this._attachDomEvents();
      this.initCanvas();
    }
  }

  /**
   * Initialize canvas binding
   */
  initCanvas() {
    this._attachCanvasEvents();
    this.refresh();
  }

  /**
   * Initialize DOM element references
   * @private
   */
  _initElements() {
    this._addInput = this.container.querySelector('.tie-layer-add-input');
    this._btnTop = this.container.querySelector('.tie-layer-btn-top');
    this._btnUp = this.container.querySelector('.tie-layer-btn-up');
    this._btnDown = this.container.querySelector('.tie-layer-btn-down');
    this._btnBottom = this.container.querySelector('.tie-layer-btn-bottom');
    this._btnClone = this.container.querySelector('.tie-layer-btn-clone');
    this._btnDelete = this.container.querySelector('.tie-layer-btn-delete');
    this._opacityRange = this.container.querySelector('.tie-layer-opacity-range');
    this._opacityVal = this.container.querySelector('.tie-layer-opacity-val');
    this._list = this.container.querySelector('.tie-layer-list');
  }

  /**
   * Get active layer ID
   * @returns {string|number|null}
   * @private
   */
  _getActiveLayerId() {
    const canvas = this.actions.getCanvas();
    if (!canvas) {
      return null;
    }
    const active = canvas.getActiveObject();
    if (active) {
      return getObjectId(active);
    }
    const activeItem = this._list.querySelector('.tie-layer-item.active');

    return activeItem ? activeItem.getAttribute('data-id') : null;
  }

  _listenDom(el, eventName, handler) {
    if (!el) {
      return;
    }
    el.addEventListener(eventName, handler);
    this._domCleanups.push(() => el.removeEventListener(eventName, handler));
  }

  /**
   * Bind toolbar action buttons via click map
   * @private
   */
  _bindToolbarButtons() {
    const bindings = [
      [this._btnTop, () => this._moveLayerToExtreme('top')],
      [this._btnBottom, () => this._moveLayerToExtreme('bottom')],
      [this._btnUp, () => this._stepLayer('up')],
      [this._btnDown, () => this._stepLayer('down')],
      [this._btnClone, () => this._cloneActiveLayer()],
      [this._btnDelete, () => this._deleteActiveLayer()],
    ];

    bindings.forEach(([btn, handler]) => {
      this._listenDom(btn, 'click', handler);
    });
  }

  /**
   * Clone currently active non-background layer
   * @private
   */
  _cloneActiveLayer() {
    const activeId = this._getActiveLayerId();
    if (activeId && activeId !== 'background') {
      this.actions.cloneLayer(activeId);
    }
  }

  /**
   * Delete currently active layer
   * @private
   */
  _deleteActiveLayer() {
    const activeId = this._getActiveLayerId();
    if (activeId) {
      this.actions.removeLayer(activeId).then(() => this.refresh());
    }
  }

  /**
   * Bind opacity range slider events
   * @private
   */
  _bindOpacityEvents() {
    if (!this._opacityRange) {
      return;
    }

    this._listenDom(this._opacityRange, 'input', () => {
      const val = parseInt(this._opacityRange.value, 10);
      this._opacityVal.textContent = `${val}%`;
      this._previewLayerOpacity(val / 100);
    });

    this._listenDom(this._opacityRange, 'change', () => {
      const val = parseInt(this._opacityRange.value, 10);
      const activeId = this._getActiveLayerId();
      if (activeId) {
        this.actions.setLayerOpacity(activeId, val / 100).then(() => this.refresh());
      }
    });
  }

  /**
   * Preview layer opacity on canvas while dragging range slider
   * @param {number} opacity - Normalized opacity (0-1)
   * @private
   */
  _previewLayerOpacity(opacity) {
    const activeId = this._getActiveLayerId();
    if (!activeId) {
      return;
    }
    const target =
      activeId === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(activeId);
    if (target) {
      target.set('opacity', opacity);
      this.actions.getCanvas().renderAll();
    }
  }

  /**
   * Attach DOM event listeners
   * @private
   */
  _attachDomEvents() {
    this._listenDom(this._addInput, 'change', (e) => {
      const [file] = e.target.files;
      if (file) {
        this.actions.addImage(file);
        e.target.value = '';
      }
    });

    this._bindToolbarButtons();
    this._bindOpacityEvents();

    if (this._list) {
      this._listenDom(this._list, 'click', (e) => this._onListClick(e));
      this._listenDom(this._list, 'dblclick', (e) => this._onListDblClick(e));
      this._attachDragEvents();
    }
  }

  /**
   * Move layer to top or bottom
   * @param {string} direction - 'top' or 'bottom'
   * @private
   */
  _moveLayerToExtreme(direction) {
    const activeId = this._getActiveLayerId();
    if (!activeId || activeId === 'background') {
      return;
    }
    const canvas = this.actions.getCanvas();
    const objects = canvas.getObjects();
    const toIndex = direction === 'top' ? objects.length - 1 : 0;
    this.actions.reorderLayer(activeId, toIndex).then(() => this.refresh());
  }

  /**
   * Step layer up or down by 1 position
   * @param {string} direction - 'up' or 'down'
   * @private
   */
  _stepLayer(direction) {
    const activeId = this._getActiveLayerId();
    const obj = activeId && activeId !== 'background' ? this.actions.getObject(activeId) : null;
    if (!obj) {
      return;
    }
    const objects = this.actions.getCanvas().getObjects();
    const currIndex = objects.indexOf(obj);
    const toIndex = direction === 'up' ? currIndex + 1 : currIndex - 1;

    if (toIndex >= 0 && toIndex < objects.length) {
      this.actions.reorderLayer(activeId, toIndex).then(() => this.refresh());
    }
  }

  /**
   * Toggle visibility of clicked layer item
   * @param {string} id - Layer ID
   * @private
   */
  _toggleItemVisibility(id) {
    const target = id === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(id);
    if (!target) {
      return;
    }
    this.actions.setLayerVisibility(id, target.visible === false);
    this.refresh();
  }

  /**
   * Toggle lock state of clicked layer item
   * @param {string} id - Layer ID
   * @private
   */
  _toggleItemLock(id) {
    if (id === 'background') {
      this.actions.setLayerLock('background', false);
      this.refresh();

      return;
    }
    const target = this.actions.getObject(id);
    if (target) {
      this.actions.setLayerLock(id, target.selectable !== false);
      this.refresh();
    }
  }

  /**
   * Handle click on layer item
   * @param {MouseEvent} e - Mouse event
   * @private
   */
  _onListClick(e) {
    const item = e.target.closest('.tie-layer-item');
    if (!item) {
      return;
    }
    const id = item.getAttribute('data-id');

    const actionHandlers = [
      ['.tie-layer-item-vis-btn', () => this._toggleItemVisibility(id)],
      ['.tie-layer-item-lock-btn', () => this._toggleItemLock(id)],
      ['.tie-layer-item-del-btn', () => this.actions.removeLayer(id).then(() => this.refresh())],
    ];
    const matched = actionHandlers.find(([selector]) => e.target.closest(selector));
    if (matched) {
      e.stopPropagation();
      matched[1]();

      return;
    }

    this.actions.selectLayer(id);
    this._highlightItem(id);
    this._updateOpacityFromTarget(id);
  }

  /**
   * Double click on layer name to inline edit
   * @param {MouseEvent} e - Mouse event
   * @private
   */
  _onListDblClick(e) {
    const nameSpan = e.target.closest('.tie-layer-item-name');
    if (!nameSpan) {
      return;
    }
    const item = nameSpan.closest('.tie-layer-item');
    const id = item.getAttribute('data-id');
    const currentName = nameSpan.textContent;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'tie-layer-rename-input';
    input.value = currentName;

    const finishRename = () => {
      const newName = input.value.trim();
      if (newName && newName !== currentName) {
        this.actions.renameLayer(id, newName);
      }
      this.refresh();
    };

    input.addEventListener('blur', finishRename);
    input.addEventListener('keydown', (ke) => {
      if (ke.key === 'Enter') {
        finishRename();
      } else if (ke.key === 'Escape') {
        this.refresh();
      }
    });

    nameSpan.replaceWith(input);
    input.focus();
    input.select();
  }

  /**
   * Attach drag & drop sorting events on list
   * @private
   */
  _attachDragEvents() {
    let draggedId = null;

    this._listenDom(this._list, 'dragstart', (e) => {
      const item = e.target.closest('.tie-layer-item');
      if (!item || item.getAttribute('data-id') === 'background') {
        e.preventDefault();

        return;
      }
      draggedId = item.getAttribute('data-id');
      e.dataTransfer.setData('text/plain', draggedId);
      e.dataTransfer.effectAllowed = 'move';
      item.classList.add('dragging');
    });

    this._listenDom(this._list, 'dragend', (e) => {
      const item = e.target.closest('.tie-layer-item');
      if (item) {
        item.classList.remove('dragging');
      }
      this._list.querySelectorAll('.tie-layer-item').forEach((el) => {
        el.classList.remove('drag-over');
      });
      draggedId = null;
    });

    this._listenDom(this._list, 'dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const item = e.target.closest('.tie-layer-item');
      if (item && item.getAttribute('data-id') !== draggedId) {
        item.classList.add('drag-over');
      }
    });

    this._listenDom(this._list, 'dragleave', (e) => {
      const item = e.target.closest('.tie-layer-item');
      if (item) {
        item.classList.remove('drag-over');
      }
    });

    this._listenDom(this._list, 'drop', (e) => {
      e.preventDefault();
      const targetItem = e.target.closest('.tie-layer-item');
      if (!targetItem || !draggedId) {
        return;
      }
      targetItem.classList.remove('drag-over');
      const targetId = targetItem.getAttribute('data-id');
      if (targetId === draggedId) {
        return;
      }

      const canvas = this.actions.getCanvas();
      const objects = canvas.getObjects();
      let targetIndex = 0;

      if (targetId !== 'background') {
        const targetObj = this.actions.getObject(targetId);
        targetIndex = targetObj ? objects.indexOf(targetObj) : 0;
      }

      this.actions.reorderLayer(draggedId, targetIndex).then(() => this.refresh());
    });
  }

  /**
   * Attach canvas event listeners
   * @private
   */
  _attachCanvasEvents() {
    if (this._canvasEventsAttached) {
      return;
    }
    const canvas = this.actions.getCanvas ? this.actions.getCanvas() : null;
    if (!canvas) {
      return;
    }
    this._canvasEventsAttached = true;

    this._canvasListeners = {
      onCanvasChange: () => this.refresh(),
      onSelectionChange: () => this._syncSelection(),
    };

    canvas.on({
      'object:added': this._canvasListeners.onCanvasChange,
      'object:removed': this._canvasListeners.onCanvasChange,
      'object:modified': this._canvasListeners.onCanvasChange,
      'selection:created': this._canvasListeners.onSelectionChange,
      'selection:updated': this._canvasListeners.onSelectionChange,
      'selection:cleared': this._canvasListeners.onSelectionChange,
    });
  }

  /**
   * Sync active selection from canvas to list
   * @private
   */
  _syncSelection() {
    const canvas = this.actions.getCanvas();
    if (!canvas) {
      return;
    }
    const active = canvas.getActiveObject();
    if (active) {
      const activeId = getObjectId(active);
      this._highlightItem(activeId);
      this._updateOpacityFromTarget(activeId);
    } else {
      this._highlightItem(null);
    }
  }

  /**
   * Highlight item in list
   * @param {string|number|null} id - Target layer id
   * @private
   */
  _highlightItem(id) {
    if (!this._list) {
      return;
    }
    this._lastRenderedHtml = null;
    this._list.querySelectorAll('.tie-layer-item').forEach((item) => {
      if (id !== null && item.getAttribute('data-id') === String(id)) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });
  }

  /**
   * Update opacity slider from active target
   * @param {string|number} id - Target layer id
   * @private
   */
  _updateOpacityFromTarget(id) {
    const target = id === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(id);
    if (target && this._opacityRange) {
      const opacity = typeof target.opacity === 'number' ? target.opacity : 1;
      const pct = Math.round(opacity * 100);
      this._opacityRange.value = pct;
      this._opacityVal.textContent = `${pct}%`;
    }
  }

  /**
   * Get layer display label
   * @param {fabric.Object} obj - Fabric object
   * @param {number} idx - Index
   * @returns {string}
   * @private
   */
  _getLayerLabel(obj, idx) {
    if (obj.layerName) {
      return obj.layerName;
    }
    const { type } = obj;
    if (type === 'i-text' || type === 'text') {
      const text = obj.text ? obj.text.substring(0, 12) : '';

      return text ? `"${text}"` : `Text ${idx}`;
    }

    return `${LAYER_LABEL_PREFIX_MAP[type] || 'Layer'} ${idx}`;
  }

  /**
   * Localize layer label/title text with fallback
   * @param {string} key - Locale key
   * @param {string} fallback - Fallback text
   * @returns {string}
   * @private
   */
  _localize(key, fallback) {
    if (this.locale && this.locale.localize) {
      return this.locale.localize(key);
    }

    return fallback;
  }

  /**
   * Build HTML list for all manageable canvas objects (top-to-bottom order)
   * @param {Array.<fabric.Object>} objects - Canvas objects
   * @param {string|null} activeId - Active object id
   * @returns {string}
   * @private
   */
  _renderLayerItemsHtml(objects, activeId) {
    const manageable = objects.filter(isManageableLayer).reverse();
    const localize = (key, fallback) => this._localize(key, fallback);

    return manageable
      .map((obj, idx) => {
        const id = getObjectId(obj);
        const label = this._getLayerLabel(obj, idx + 1);

        return buildLayerItemHtml({
          obj,
          id,
          label,
          isActive: activeId === id,
          localize,
        });
      })
      .join('');
  }

  /**
   * Refresh layer list from canvas
   */
  refresh() {
    const canvas = this._list && this.actions.getCanvas ? this.actions.getCanvas() : null;
    if (!canvas) {
      return;
    }

    const active = canvas.getActiveObject();
    const activeId = active ? getObjectId(active) : null;
    let html = this._renderLayerItemsHtml(canvas.getObjects(), activeId);

    const legacyBg = this.actions.getLegacyCanvasImage
      ? this.actions.getLegacyCanvasImage()
      : this.actions.getCanvasImage && this.actions.getCanvasImage();
    const bgImage = canvas.backgroundImage || legacyBg;
    if (bgImage && (!canvas.contains || !canvas.contains(bgImage))) {
      const bgLabel = this._localize('Background', '画布底图');
      html += buildBackgroundItemHtml(bgImage, bgLabel, (key, fallback) =>
        this._localize(key, fallback)
      );
    }

    if (this._lastRenderedHtml !== html) {
      this._list.innerHTML = html;
      this._lastRenderedHtml = html;
    }

    if (active) {
      this._updateOpacityFromTarget(activeId);
    }
  }

  /**
   * Destroy layer instance
   */
  destroy() {
    if (this._domCleanups) {
      this._domCleanups.forEach((cleanup) => cleanup());
      this._domCleanups = [];
    }
    if (this._canvasEventsAttached && this.actions.getCanvas) {
      const canvas = this.actions.getCanvas();
      if (canvas && canvas.off && this._canvasListeners) {
        canvas.off({
          'object:added': this._canvasListeners.onCanvasChange,
          'object:removed': this._canvasListeners.onCanvasChange,
          'object:modified': this._canvasListeners.onCanvasChange,
          'selection:created': this._canvasListeners.onSelectionChange,
          'selection:updated': this._canvasListeners.onSelectionChange,
          'selection:cleared': this._canvasListeners.onSelectionChange,
        });
      }
      this._canvasEventsAttached = false;
      this._canvasListeners = null;
    }
    this._list = null;
    this._lastRenderedHtml = null;
    this.container = null;
    this.paletteElement = null;
  }
}

export default Layer;
