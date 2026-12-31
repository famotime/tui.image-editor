import templateHtml from '@/ui/template/submenu/layer';
import { isNil, stamp } from '@/util';
import { layerIcons, getLayerTypeIcon } from '@/ui/icons/layerIcons';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';

const THUMB_SIZE = 28;

const LAYER_LABEL_PREFIX_MAP = {
  image: 'Image',
  rect: 'Rectangle',
  circle: 'Circle',
  triangle: 'Triangle',
  icon: 'Icon',
  group: 'Group',
};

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

/**
 * Filter manageable layers (excluding cropzone, resizezone, untagged standalone brush paths, etc.)
 * @param {fabric.Object} obj - Fabric object
 * @returns {boolean}
 */
function isManageableLayer(obj) {
  if (!isManageableLayerObject(obj)) {
    return false;
  }

  return obj.type !== 'path' || Boolean(obj.isIcon) || Boolean(obj.layerGroupId);
}

/**
 * Compute lightweight cache signature for object thumbnail invalidation
 * @param {fabric.Object} obj - Fabric object
 * @returns {string}
 */
function getThumbnailSignature(obj) {
  return [
    obj.type,
    obj.width,
    obj.height,
    obj.cropX || 0,
    obj.cropY || 0,
    obj.scaleX || 1,
    obj.scaleY || 1,
    obj.angle || 0,
    obj.fill || '',
    obj.stroke || '',
    obj.text || '',
  ].join('|');
}

/**
 * Render a 28x28 thumbnail data URL for a fabric object (returns null in headless/mock envs)
 * @param {fabric.Object} obj - Fabric object
 * @returns {string|null}
 */
// eslint-disable-next-line complexity
function renderObjectThumbnailUrl(obj) {
  if (typeof document === 'undefined' || !obj || typeof obj.render !== 'function') {
    return null;
  }

  // Skip real canvas drawing when image element is missing/mocked
  if (obj.type === 'image' && (!obj._element || typeof obj._element.nodeName !== 'string')) {
    return null;
  }

  try {
    const el = document.createElement('canvas');
    el.width = THUMB_SIZE;
    el.height = THUMB_SIZE;
    const ctx = el.getContext ? el.getContext('2d') : null;
    if (!ctx) {
      return null;
    }

    const bound = obj.getBoundingRect
      ? obj.getBoundingRect(true, true)
      : { left: 0, top: 0, width: obj.width || 1, height: obj.height || 1 };
    const bw = Math.max(1, bound.width);
    const bh = Math.max(1, bound.height);
    const scale = Math.min((THUMB_SIZE - 4) / bw, (THUMB_SIZE - 4) / bh);

    ctx.save();
    ctx.translate(THUMB_SIZE / 2, THUMB_SIZE / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(bound.left + bw / 2), -(bound.top + bh / 2));
    obj.render(ctx);
    ctx.restore();

    const url = el.toDataURL('image/png');

    return url && url !== 'data:,' && !url.includes('data:,') ? url : null;
  } catch (e) {
    return null;
  }
}

/**
 * Aggregate canvas objects (top-to-bottom) and collapse stroke-session paths into virtual group entries
 * @param {Array.<fabric.Object>} objects - Canvas objects
 * @param {Function} getLabel - Label resolver
 * @returns {Array.<Object>}
 */
function buildLayerEntries(objects, getLabel) {
  const manageable = objects.filter(isManageableLayer).reverse();
  const entries = [];
  const strokeMap = new Map();

  manageable.forEach((obj, idx) => {
    if (obj.type === 'path' && obj.layerGroupId) {
      const existing = strokeMap.get(obj.layerGroupId);
      if (existing) {
        existing.objects.push(obj);

        return;
      }
      const entry = {
        kind: 'strokeGroup',
        id: obj.layerGroupId,
        obj,
        objects: [obj],
        label: obj._isMosaicPath
          ? '马赛克图层'
          : obj.layerGroupLabel || `涂鸦图层 ${entries.length + 1}`,
      };
      strokeMap.set(obj.layerGroupId, entry);
      entries.push(entry);

      return;
    }

    const id = getObjectId(obj);
    entries.push({
      kind: 'single',
      id,
      obj,
      objects: [obj],
      label: getLabel(obj, idx + 1),
    });
  });

  return entries;
}

/**
 * Build HTML string for a single layer row
 * @param {Object} params - Item render data
 * @returns {string}
 */
// eslint-disable-next-line complexity
function buildLayerItemHtml({ entry, isActive, isEditing, thumbUrl, localize }) {
  const { obj, id, label, kind, objects } = entry;
  const isVisible = objects.some((o) => o.visible !== false);
  const isLocked = objects.every((o) => o.selectable === false);
  const stateClasses = [
    isActive || isEditing ? 'active' : '',
    isEditing ? 'editing' : '',
    isLocked ? 'locked' : '',
    !isVisible ? 'hidden' : '',
    kind === 'strokeGroup' ? 'stroke-group' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const dragTitle = localize('Drag to reorder', '拖拽排序');
  const visTitle = isVisible ? localize('Hide', '隐藏') : localize('Show', '显示');
  const lockTitle = isLocked ? localize('Unlock', '解锁') : localize('Lock', '锁定');
  const moreTitle = localize('More', '更多');
  const countBadge = kind === 'strokeGroup' && objects.length > 1 ? ` (${objects.length})` : '';
  const countBadgeHtml =
    kind === 'strokeGroup' && objects.length > 1
      ? `<span class="tie-layer-item-count"> (${objects.length})</span>`
      : '';
  const thumbInner = thumbUrl
    ? `<img class="tie-layer-thumb-img" src="${thumbUrl}" alt="" />`
    : getLayerTypeIcon(obj.type);

  return `
        <li class="tie-layer-item ${stateClasses}" data-id="${id}" data-kind="${kind}" data-type="${
    obj.type
  }" draggable="true">
          <div class="tie-layer-item-drag-handle" tooltip-content="${dragTitle}" aria-label="${dragTitle}">${
    layerIcons.gripVertical
  }</div>
          <div class="tie-layer-item-thumb">${thumbInner}</div>
          <span class="tie-layer-item-name" data-raw-name="${label}" title="${label}${countBadge}">${label}${countBadgeHtml}</span>
          <button type="button" class="tie-layer-item-vis-btn" tooltip-content="${visTitle}" aria-label="${visTitle}">
            ${isVisible ? layerIcons.eye : layerIcons.eyeOff}
          </button>
          <button type="button" class="tie-layer-item-lock-btn" tooltip-content="${lockTitle}" aria-label="${lockTitle}">
            ${isLocked ? layerIcons.lock : layerIcons.unlock}
          </button>
          <button type="button" class="tie-layer-item-more-btn" tooltip-content="${moreTitle}" aria-label="${moreTitle}">
            ${layerIcons.moreHorizontal}
          </button>
        </li>
      `;
}

/**
 * Build HTML string for legacy detached canvas background image item (if explicitly present)
 * @param {fabric.Image} bgImage - Background image object
 * @param {string} bgLabel - Localized background label
 * @param {Function} localize - Localization helper
 * @returns {string}
 */
function buildBackgroundItemHtml(bgImage, bgLabel, localize) {
  const isVisible = bgImage.visible !== false;
  const visTitle = isVisible ? localize('Hide', '隐藏') : localize('Show', '显示');
  const unlockBgTitle = localize('Click to unlock as normal layer', '点击解锁为普通图层');

  return `
        <li class="tie-layer-item tie-layer-bg-item ${
          !isVisible ? 'hidden' : ''
        }" data-id="background">
          <div class="tie-layer-item-drag-handle disabled">${layerIcons.gripVertical}</div>
          <div class="tie-layer-item-thumb">${layerIcons.typeBackground}</div>
          <span class="tie-layer-item-name" title="${bgLabel}">${bgLabel}</span>
          <button type="button" class="tie-layer-item-vis-btn" tooltip-content="${visTitle}" aria-label="${visTitle}">
            ${isVisible ? layerIcons.eye : layerIcons.eyeOff}
          </button>
          <button type="button" class="tie-layer-item-lock-btn" tooltip-content="${unlockBgTitle}" aria-label="${unlockBgTitle}">${
    layerIcons.lock
  }</button>
        </li>
      `;
}

/**
 * Layer Management UI Component (V2: Thumbnails, Blend Mode, Multi-select, Context Menu, Stitch & Artboard Bar)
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
    this._thumbCache = new WeakMap();
    this._selectedIds = new Set();
    this._lastClickedId = null;
    this._contextTargetId = null;
    this._entries = [];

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
    const q = (sel) => this.container.querySelector(sel);
    this._addInput = q('.tie-layer-add-input');
    this._btnStitchToggle = q('.tie-layer-stitch-btn');
    this._btnFitCanvas = q('.tie-layer-fit-btn');
    this._stitchPopover = q('.tie-layer-stitch-popover');
    this._stitchNormCheck = q('.tie-stitch-normalize-input');
    this._stitchGapInput = q('.tie-stitch-gap-input');
    this._blendSelect = q('.tie-layer-blend-select');
    this._opacityRange = q('.tie-layer-opacity-range');
    this._opacityVal = q('.tie-layer-opacity-val');
    this._list = q('.tie-layer-list');
    this._listContainer = q('.tie-layer-list-container');
    this._artboardBar = q('.tie-layer-artboard-bar');
    this._artboardSizeBtn = q('.tie-layer-artboard-size-btn');
    this._artboardSizeText = q('.tie-layer-artboard-size-text');
    this._artboardEditBox = q('.tie-layer-artboard-edit');
    this._artboardWInput = q('.tie-artboard-w-input');
    this._artboardHInput = q('.tie-artboard-h-input');
    this._artboardApplyBtn = q('.tie-artboard-apply-btn');
    this._artboardBgPicker = q('.tie-artboard-bg-picker');
    this._contextMenu = q('.tie-layer-context-menu');
  }

  _listenDom(el, eventName, handler) {
    if (!el) {
      return;
    }
    el.addEventListener(eventName, handler);
    this._domCleanups.push(() => el.removeEventListener(eventName, handler));
  }

  /**
   * Get primary active layer id
   * @returns {string|null}
   * @private
   */
  _getActiveLayerId() {
    const canvas = this.actions.getCanvas ? this.actions.getCanvas() : null;
    if (canvas) {
      const active = canvas.getActiveObject();
      if (active) {
        if (active.type === 'activeSelection' && active.getObjects && active.getObjects()[0]) {
          return getObjectId(active.getObjects()[0]);
        }

        return getObjectId(active);
      }
    }
    if (this._selectedIds.size > 0) {
      return Array.from(this._selectedIds)[0];
    }

    return null;
  }

  /**
   * Resolve entry by layer id (supports single objects and virtual stroke groups)
   * @param {string} id - Layer id
   * @returns {Object|null}
   * @private
   */
  _findEntry(id) {
    return this._entries.find((entry) => String(entry.id) === String(id)) || null;
  }

  /**
   * Attach all DOM listeners
   * @private
   */
  _attachDomEvents() {
    this._listenDom(this._addInput, 'change', (e) => {
      const { files } = e.target;
      if (files && files.length > 0 && this.actions.addImage) {
        for (let i = 0; i < files.length; i += 1) {
          this.actions.addImage(files[i]);
        }
        e.target.value = '';
      }
    });

    this._bindStitchAndAlignEvents();
    this._bindPropertyEvents();
    this._bindArtboardBarEvents();
    this._bindContextMenuEvents();

    if (this._list) {
      this._listenDom(this._list, 'click', (e) => this._onListClick(e));
      this._listenDom(this._list, 'dblclick', (e) => this._onListDblClick(e));
      this._listenDom(this._list, 'contextmenu', (e) => this._onListContextMenu(e));
      this._attachDragEvents();
    }
  }

  /**
   * Bind quick stitch & align popover actions
   * @private
   */
  _bindStitchAndAlignEvents() {
    this._listenDom(this._btnStitchToggle, 'click', () => {
      if (!this._stitchPopover) {
        return;
      }
      const isHidden = this._stitchPopover.style.display === 'none';
      this._stitchPopover.style.display = isHidden ? 'block' : 'none';
    });

    this._listenDom(this._btnFitCanvas, 'click', () => {
      if (this.actions.fitCanvasToLayers) {
        this.actions.fitCanvasToLayers().then(() => this.refresh());
      }
    });

    if (this._stitchPopover) {
      this._listenDom(this._stitchPopover, 'click', (e) => {
        const stitchBtn = e.target.closest('[data-stitch]');
        if (stitchBtn && this.actions.stitchLayers) {
          const direction = stitchBtn.getAttribute('data-stitch');
          const normalize =
            this._stitchNormCheck && this._stitchNormCheck.checked ? 'matchFirst' : 'none';
          const gap = this._stitchGapInput ? parseInt(this._stitchGapInput.value, 10) || 0 : 0;
          const targetIds = this._selectedIds.size >= 2 ? Array.from(this._selectedIds) : null;
          this.actions
            .stitchLayers({ direction, normalize, gap, targetIds })
            .then(() => this.refresh());

          return;
        }

        const alignBtn = e.target.closest('[data-align]');
        if (alignBtn && this.actions.alignLayers) {
          const alignType = alignBtn.getAttribute('data-align');
          const targetIds = this._selectedIds.size > 0 ? Array.from(this._selectedIds) : null;
          this.actions.alignLayers(alignType, targetIds).then(() => this.refresh());
        }
      });
    }
  }

  /**
   * Bind blend mode & opacity slider events
   * @private
   */
  _bindPropertyEvents() {
    if (this._blendSelect) {
      this._listenDom(this._blendSelect, 'change', () => {
        const activeId = this._getActiveLayerId();
        if (activeId && activeId !== 'background' && this.actions.setLayerBlendMode) {
          this.actions
            .setLayerBlendMode(activeId, this._blendSelect.value)
            .then(() => this.refresh());
        }
      });
    }

    if (this._opacityRange) {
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
  }

  /**
   * Bind bottom pinned artboard dimension & background swatch events
   * @private
   */
  _bindArtboardBarEvents() {
    this._listenDom(this._artboardSizeBtn, 'click', () => {
      if (!this._artboardEditBox) {
        return;
      }
      const isHidden = this._artboardEditBox.style.display === 'none';
      if (isHidden && this._stitchPopover) {
        this._stitchPopover.style.display = 'none';
      }
      this._artboardEditBox.style.display = isHidden ? 'flex' : 'none';
      if (isHidden && this.actions.getArtboard) {
        const ab = this.actions.getArtboard() || {};
        if (this._artboardWInput) {
          this._artboardWInput.value = ab.width || 800;
        }
        if (this._artboardHInput) {
          this._artboardHInput.value = ab.height || 600;
        }
      }
    });

    const submitArtboardSize = () => {
      const width = this._artboardWInput ? parseInt(this._artboardWInput.value, 10) : 0;
      const height = this._artboardHInput ? parseInt(this._artboardHInput.value, 10) : 0;
      if (width > 0 && height > 0 && this.actions.updateArtboardDimension) {
        this.actions.updateArtboardDimension({ width, height }).then(() => {
          if (this._artboardEditBox) {
            this._artboardEditBox.style.display = 'none';
          }
          this.refresh();
        });
      }
    };

    const onArtboardInputKeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitArtboardSize();
      } else if (e.key === 'Escape' && this._artboardEditBox) {
        e.preventDefault();
        this._artboardEditBox.style.display = 'none';
      }
    };

    if (this._artboardWInput) {
      this._listenDom(this._artboardWInput, 'keydown', onArtboardInputKeydown);
    }
    if (this._artboardHInput) {
      this._listenDom(this._artboardHInput, 'keydown', onArtboardInputKeydown);
    }

    this._listenDom(this._artboardApplyBtn, 'click', submitArtboardSize);

    this.container.querySelectorAll('.tie-artboard-bg-btn').forEach((btn) => {
      this._listenDom(btn, 'click', () => {
        const bg = btn.getAttribute('data-bg');
        if (this.actions.setArtboardBackground) {
          this.actions.setArtboardBackground(bg).then(() => this._syncArtboardBar());
        }
      });
    });

    this._listenDom(this._artboardBgPicker, 'change', (e) => {
      if (this.actions.setArtboardBackground) {
        this.actions.setArtboardBackground(e.target.value).then(() => this._syncArtboardBar());
      }
    });
  }

  /**
   * Bind layer context menu clicks and dismissal
   * @private
   */
  _bindContextMenuEvents() {
    if (this._contextMenu) {
      this._listenDom(this._contextMenu, 'click', (e) => {
        const item = e.target.closest('.tie-ctx-item');
        if (!item) {
          return;
        }
        const actionKey = item.getAttribute('data-ctx');
        const targetId = this._contextTargetId || this._getActiveLayerId();
        this._hideContextMenu();
        this._executeContextAction(actionKey, targetId);
      });
    }

    if (typeof document !== 'undefined') {
      this._listenDom(document, 'click', (e) => {
        if (
          this._contextMenu &&
          this._contextMenu.style.display !== 'none' &&
          !this._contextMenu.contains(e.target) &&
          !e.target.closest('.tie-layer-item-more-btn')
        ) {
          this._hideContextMenu();
        }
        if (
          this._stitchPopover &&
          this._stitchPopover.style.display !== 'none' &&
          !this._stitchPopover.contains(e.target) &&
          !e.target.closest('.tie-layer-stitch-btn')
        ) {
          this._stitchPopover.style.display = 'none';
        }
        if (
          this._artboardEditBox &&
          this._artboardEditBox.style.display !== 'none' &&
          !this._artboardEditBox.contains(e.target) &&
          !e.target.closest('.tie-layer-artboard-size-btn')
        ) {
          this._artboardEditBox.style.display = 'none';
        }
      });
      this._listenDom(document, 'keydown', (e) => {
        if (e.key === 'Escape') {
          if (this._contextMenu && this._contextMenu.style.display !== 'none') {
            this._hideContextMenu();
          }
          if (this._stitchPopover && this._stitchPopover.style.display !== 'none') {
            this._stitchPopover.style.display = 'none';
          }
          if (this._artboardEditBox && this._artboardEditBox.style.display !== 'none') {
            this._artboardEditBox.style.display = 'none';
          }
        }
      });
    }

    if (this._listContainer) {
      this._listenDom(this._listContainer, 'scroll', () => this._hideContextMenu());
    }
    if (typeof window !== 'undefined') {
      this._listenDom(window, 'resize', () => this._hideContextMenu());
    }
  }

  /**
   * Show floating context menu for target layer item (viewport-fixed with auto-flip)
   * @param {string} id - Layer id
   * @param {number} clientX - Pointer X
   * @param {number} clientY - Pointer Y
   * @private
   */
  // eslint-disable-next-line complexity
  _showContextMenu(id, clientX, clientY) {
    if (!this._contextMenu || id === 'background') {
      return;
    }
    this._contextTargetId = id;
    const entry = this._findEntry(id);
    const obj = entry ? entry.obj : this.actions.getObject(id);
    const isStrokeGroup = Boolean(entry && entry.kind === 'strokeGroup');
    const isImage = Boolean(!isStrokeGroup && obj && obj.type === 'image');
    const isGroup = Boolean(obj && obj.type === 'group');
    const canGroup = this._selectedIds.size >= 2;
    const entryIndex = this._entries.findIndex((e) => e.id === id);
    const isTop = entryIndex === 0;
    const isBottom = entryIndex === this._entries.length - 1;
    const visibleCount = this._entries.filter((e) =>
      e.objects.some((o) => o.visible !== false)
    ).length;

    const setVis = (key, visible) => {
      const el = this._contextMenu.querySelector(`[data-ctx="${key}"]`);
      if (el) {
        el.style.display = visible ? 'block' : 'none';
      }
    };
    setVis('cropContent', isImage);
    setVis('top', !isTop);
    setVis('up', !isTop);
    setVis('down', !isBottom);
    setVis('bottom', !isBottom);
    setVis('group', canGroup);
    setVis('ungroup', isGroup);
    setVis('mergeDown', !isStrokeGroup && !isBottom && this._entries.length >= 2);
    setVis('mergeVisible', visibleCount >= 2);

    this._collapseContextMenuDividers();

    this._contextMenu.style.display = 'block';
    if (typeof this._contextMenu.showPopover === 'function') {
      try {
        this._contextMenu.showPopover();
      } catch (e) {
        // Ignore if already open or unsupported in headless environment
      }
    }

    const margin = 8;
    const vw = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 720;
    const menuRect = this._contextMenu.getBoundingClientRect
      ? this._contextMenu.getBoundingClientRect()
      : { width: 152, height: 260 };
    const menuW = menuRect.width || 152;
    const menuH = menuRect.height || 260;

    let left = clientX;
    let top = clientY;
    if (left + menuW > vw - margin) {
      left = clientX - menuW;
    }
    if (top + menuH > vh - margin) {
      top = clientY - menuH;
    }

    left = Math.max(margin, Math.min(vw - menuW - margin, left));
    top = Math.max(margin, Math.min(vh - menuH - margin, top));

    this._contextMenu.style.left = `${Math.round(left)}px`;
    this._contextMenu.style.top = `${Math.round(top)}px`;
  }

  /**
   * Collapse leading, trailing, or consecutive dividers in context menu
   * @private
   */
  _collapseContextMenuDividers() {
    if (!this._contextMenu) {
      return;
    }
    const items = Array.from(this._contextMenu.children);
    let lastVisibleWasDivider = true;
    let lastDivider = null;

    items.forEach((el) => {
      const isDivider = el.classList.contains('tie-ctx-divider');
      if (isDivider) {
        if (lastVisibleWasDivider) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          lastVisibleWasDivider = true;
          lastDivider = el;
        }
      } else if (el.style.display !== 'none') {
        lastVisibleWasDivider = false;
        lastDivider = null;
      }
    });

    if (lastVisibleWasDivider && lastDivider) {
      lastDivider.style.display = 'none';
    }
  }

  _hideContextMenu() {
    if (this._contextMenu) {
      if (typeof this._contextMenu.hidePopover === 'function') {
        try {
          this._contextMenu.hidePopover();
        } catch (e) {
          // Ignore if already closed
        }
      }
      this._contextMenu.style.display = 'none';
    }
  }

  /**
   * Dispatch layer context menu action
   * @param {string} actionKey - Context action key
   * @param {string|null} id - Target layer id
   * @private
   */
  // eslint-disable-next-line complexity
  _executeContextAction(actionKey, id) {
    const actionsMap = {
      top: () => this._moveLayerToExtreme('top', id),
      bottom: () => this._moveLayerToExtreme('bottom', id),
      up: () => this._stepLayer('up', id),
      down: () => this._stepLayer('down', id),
      clone: () => id && id !== 'background' && this.actions.cloneLayer(id),
      delete: () => this._removeLayerOrGroup(id),
      cropContent: () =>
        id && this.actions.enterImageCropEdit && this.actions.enterImageCropEdit(id),
      group: () =>
        this.actions.groupLayers &&
        this.actions.groupLayers(Array.from(this._selectedIds)).then(() => this.refresh()),
      ungroup: () =>
        id && this.actions.ungroupLayer && this.actions.ungroupLayer(id).then(() => this.refresh()),
      mergeDown: () =>
        id &&
        this.actions.mergeDownLayer &&
        this.actions.mergeDownLayer(id).then(() => this.refresh()),
      mergeVisible: () =>
        this.actions.mergeVisibleLayers &&
        this.actions.mergeVisibleLayers().then(() => this.refresh()),
    };

    if (actionsMap[actionKey]) {
      actionsMap[actionKey]();
    }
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
    const entry = this._findEntry(activeId);
    if (entry && entry.kind === 'strokeGroup') {
      entry.objects.forEach((o) => o.set('opacity', opacity));
      this.actions.getCanvas().renderAll();

      return;
    }
    const target =
      activeId === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(activeId);
    if (target) {
      target.set('opacity', opacity);
      this.actions.getCanvas().renderAll();
    }
  }

  _moveLayerToExtreme(direction, explicitId = null) {
    const activeId = explicitId || this._getActiveLayerId();
    if (!activeId || activeId === 'background') {
      return;
    }
    const objects = this.actions.getCanvas().getObjects();
    const toIndex = direction === 'top' ? objects.length - 1 : 0;
    this.actions.reorderLayer(activeId, toIndex).then(() => this.refresh());
  }

  _stepLayer(direction, explicitId = null) {
    const activeId = explicitId || this._getActiveLayerId();
    if (!activeId || activeId === 'background') {
      return;
    }
    const entry = this._findEntry(activeId);
    const obj = entry ? entry.obj : this.actions.getObject(activeId);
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

  _toggleItemVisibility(id) {
    const entry = this._findEntry(id);
    if (entry && entry.kind === 'strokeGroup') {
      const nextVis = !entry.objects.some((o) => o.visible !== false);
      Promise.resolve(this.actions.setLayerVisibility(id, nextVis)).then(() => this.refresh());

      return;
    }
    const target = id === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(id);
    if (target) {
      this.actions.setLayerVisibility(id, target.visible === false);
      this.refresh();
    }
  }

  _toggleItemLock(id) {
    if (id === 'background') {
      this.actions.setLayerLock('background', false);
      this.refresh();

      return;
    }
    const entry = this._findEntry(id);
    if (entry && entry.kind === 'strokeGroup') {
      const nextLock = !entry.objects.every((o) => o.selectable === false);
      Promise.resolve(this.actions.setLayerLock(id, nextLock)).then(() => this.refresh());

      return;
    }
    const target = this.actions.getObject(id);
    if (target) {
      this.actions.setLayerLock(id, target.selectable !== false);
      this.refresh();
    }
  }

  _removeLayerOrGroup(id) {
    if (!id) {
      return Promise.resolve();
    }

    return Promise.resolve(this.actions.removeLayer(id)).then(() => this.refresh());
  }

  /**
   * Handle click on layer item (single, Ctrl/Meta multi, Shift range, or action buttons)
   * @param {MouseEvent} e - Mouse event
   * @private
   */
  // eslint-disable-next-line complexity
  _onListClick(e) {
    const item = e.target.closest('.tie-layer-item');
    if (!item) {
      return;
    }
    const id = item.getAttribute('data-id');

    const visBtn = e.target.closest('.tie-layer-item-vis-btn');
    if (visBtn) {
      e.stopPropagation();
      this._toggleItemVisibility(id);

      return;
    }
    const lockBtn = e.target.closest('.tie-layer-item-lock-btn');
    if (lockBtn) {
      e.stopPropagation();
      this._toggleItemLock(id);

      return;
    }
    const moreBtn = e.target.closest('.tie-layer-item-more-btn');
    if (moreBtn) {
      e.stopPropagation();
      const r = moreBtn.getBoundingClientRect
        ? moreBtn.getBoundingClientRect()
        : { left: 100, bottom: 100 };
      this._showContextMenu(id, r.left, r.bottom || r.top);

      return;
    }

    if (id !== 'background' && (e.ctrlKey || e.metaKey)) {
      if (this._selectedIds.has(id)) {
        this._selectedIds['delete'](id);
      } else {
        this._selectedIds.add(id);
      }
      this._lastClickedId = id;
      this._applySelectionToCanvas();
    } else if (id !== 'background' && e.shiftKey && this._lastClickedId) {
      const ids = this._entries.map((entry) => String(entry.id));
      const a = ids.indexOf(String(this._lastClickedId));
      const b = ids.indexOf(String(id));
      if (a !== -1 && b !== -1) {
        const [start, end] = a < b ? [a, b] : [b, a];
        this._selectedIds = new Set(ids.slice(start, end + 1));
      } else {
        this._selectedIds = new Set([id]);
      }
      this._applySelectionToCanvas();
    } else {
      this._selectedIds = new Set([id]);
      this._lastClickedId = id;
      this.actions.selectLayer(id);
    }

    this._highlightItems(this._selectedIds);
    this._updatePropsFromTarget(id);
  }

  /**
   * Sync multi-selection ids back to canvas ActiveSelection
   * @private
   */
  _applySelectionToCanvas() {
    const ids = Array.from(this._selectedIds).filter((id) => id !== 'background');
    if (ids.length === 0) {
      this.actions.selectLayer('background');
    } else if (ids.length === 1) {
      this.actions.selectLayer(ids[0]);
    } else if (this.actions.selectLayers) {
      this.actions.selectLayers(ids);
    }
  }

  _onListContextMenu(e) {
    const item = e.target.closest('.tie-layer-item');
    if (!item) {
      return;
    }
    e.preventDefault();
    const id = item.getAttribute('data-id');
    if (!this._selectedIds.has(id)) {
      this._selectedIds = new Set([id]);
      this._lastClickedId = id;
      this.actions.selectLayer(id);
      this._highlightItems(this._selectedIds);
    }
    this._showContextMenu(id, e.clientX, e.clientY);
  }

  _onListDblClick(e) {
    const nameSpan = e.target.closest('.tie-layer-item-name');
    if (!nameSpan) {
      return;
    }
    const item = nameSpan.closest('.tie-layer-item');
    const id = item.getAttribute('data-id');
    if (!id || id === 'background') {
      return;
    }
    const currentName = nameSpan.getAttribute('data-raw-name') || nameSpan.textContent;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'tie-layer-rename-input';
    input.value = currentName;

    let settled = false;
    const finishRename = (commit) => {
      if (settled) {
        return;
      }
      settled = true;
      if (commit) {
        const newName = input.value.trim();
        if (newName && newName !== currentName) {
          this.actions.renameLayer(id, newName);
        }
      }
      this._lastRenderedHtml = null;
      this.refresh();
    };

    input.addEventListener('click', (ce) => ce.stopPropagation());
    input.addEventListener('dblclick', (ce) => ce.stopPropagation());
    input.addEventListener('blur', () => finishRename(true));
    input.addEventListener('keydown', (ke) => {
      if (ke.key === 'Enter') {
        ke.preventDefault();
        finishRename(true);
      } else if (ke.key === 'Escape') {
        ke.preventDefault();
        finishRename(false);
      }
    });

    nameSpan.replaceWith(input);
    input.focus();
    input.select();
  }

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
        el.classList.remove('drag-over', 'drag-over-bottom');
      });
      draggedId = null;
    });

    this._listenDom(this._list, 'dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const item = e.target.closest('.tie-layer-item');
      if (item && item.getAttribute('data-id') !== draggedId) {
        const rect = item.getBoundingClientRect ? item.getBoundingClientRect() : null;
        const isBottomHalf = rect && rect.height > 0 && e.clientY > rect.top + rect.height / 2;
        item.classList.toggle('drag-over', !isBottomHalf);
        item.classList.toggle('drag-over-bottom', Boolean(isBottomHalf));
      }
    });

    this._listenDom(this._list, 'dragleave', (e) => {
      const item = e.target.closest('.tie-layer-item');
      if (item && (!e.relatedTarget || !item.contains(e.relatedTarget))) {
        item.classList.remove('drag-over', 'drag-over-bottom');
      }
    });

    this._listenDom(this._list, 'drop', (e) => {
      e.preventDefault();
      const targetItem = e.target.closest('.tie-layer-item');
      if (!targetItem || !draggedId) {
        return;
      }
      const isBottomHalf = targetItem.classList.contains('drag-over-bottom');
      targetItem.classList.remove('drag-over', 'drag-over-bottom');
      const targetId = targetItem.getAttribute('data-id');
      if (targetId === draggedId) {
        return;
      }

      const objects = this.actions.getCanvas().getObjects();
      let targetIndex = 0;

      if (targetId !== 'background') {
        const targetEntry = this._findEntry(targetId);
        const targetObj = targetEntry ? targetEntry.obj : this.actions.getObject(targetId);
        const baseIndex = targetObj ? objects.indexOf(targetObj) : 0;
        targetIndex = isBottomHalf ? Math.max(0, baseIndex - 1) : baseIndex;
      }

      this.actions.reorderLayer(draggedId, targetIndex).then(() => this.refresh());
    });
  }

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
      onEditContextChange: () => this.refresh(),
    };

    canvas.on({
      'object:added': this._canvasListeners.onCanvasChange,
      'object:removed': this._canvasListeners.onCanvasChange,
      'object:modified': this._canvasListeners.onCanvasChange,
      'selection:created': this._canvasListeners.onSelectionChange,
      'selection:updated': this._canvasListeners.onSelectionChange,
      'selection:cleared': this._canvasListeners.onSelectionChange,
    });

    if (this.actions.onEditContextChange) {
      this.actions.onEditContextChange(this._canvasListeners.onEditContextChange);
    }
  }

  _getEditContext() {
    return this.actions.getEditContext ? this.actions.getEditContext() : null;
  }

  _syncSelection() {
    const canvas = this.actions.getCanvas ? this.actions.getCanvas() : null;
    if (!canvas) {
      return;
    }
    const editContext = this._getEditContext();
    if (editContext && editContext.scope === 'layer' && editContext.targetId) {
      this._selectedIds = new Set([String(editContext.targetId)]);
      this._highlightItems(this._selectedIds);
      this._updatePropsFromTarget(String(editContext.targetId));

      return;
    }

    const active = canvas.getActiveObject();
    if (active && isManageableLayerObject(active)) {
      if (active.type === 'activeSelection' && active.getObjects) {
        this._selectedIds = new Set(active.getObjects().map((o) => getObjectId(o)));
      } else {
        const activeId = getObjectId(active);
        this._selectedIds = new Set([activeId]);
      }
      this._highlightItems(this._selectedIds);
      const [firstId] = Array.from(this._selectedIds);
      if (firstId) {
        this._updatePropsFromTarget(firstId);
      }
    } else if (!editContext) {
      this._selectedIds.clear();
      this._highlightItems(this._selectedIds);
      this._setPropsBarEnabled(false);
    }
  }

  /**
   * Toggle blend/opacity property bar availability based on active selection
   * @param {boolean} enabled - Whether a layer is selected
   * @private
   */
  _setPropsBarEnabled(enabled) {
    if (this._opacityRange) {
      this._opacityRange.disabled = !enabled;
    }
    if (this._blendSelect) {
      this._blendSelect.disabled = !enabled;
    }
    const propsBar = this.container ? this.container.querySelector('.tie-layer-props-bar') : null;
    if (propsBar) {
      propsBar.classList.toggle('is-disabled', !enabled);
    }
  }

  _highlightItems(idSet) {
    if (!this._list) {
      return;
    }
    this._lastRenderedHtml = null;
    this._list.querySelectorAll('.tie-layer-item').forEach((item) => {
      const id = item.getAttribute('data-id');
      item.classList[idSet && idSet.has(id) ? 'add' : 'remove']('active');
    });
  }

  _updatePropsFromTarget(id) {
    const entry = this._findEntry(id);
    let target = entry ? entry.obj : null;
    if (!target) {
      target = id === 'background' ? this.actions.getCanvasImage() : this.actions.getObject(id);
    }
    if (!target) {
      this._setPropsBarEnabled(false);

      return;
    }
    this._setPropsBarEnabled(true);
    if (this._opacityRange) {
      const opacity = typeof target.opacity === 'number' ? target.opacity : 1;
      const pct = Math.round(opacity * 100);
      this._opacityRange.value = pct;
      this._opacityVal.textContent = `${pct}%`;
    }
    if (this._blendSelect) {
      this._blendSelect.value = target.globalCompositeOperation || 'source-over';
    }
  }

  _syncArtboardBar() {
    if (!this.actions.getArtboard) {
      return;
    }
    const ab = this.actions.getArtboard();
    if (!ab) {
      return;
    }
    if (this._artboardSizeText) {
      this._artboardSizeText.textContent = `${ab.width || 0} × ${ab.height || 0}`;
    }
    const activeBg = ab.background || 'transparent';
    this.container.querySelectorAll('.tie-artboard-bg-btn').forEach((btn) => {
      const isMatch = btn.getAttribute('data-bg') === activeBg;
      btn.classList[isMatch ? 'add' : 'remove']('active');
    });

    const editContext = this._getEditContext();
    const isArtboardEditing = Boolean(editContext && editContext.scope === 'artboard');
    if (this._artboardBar) {
      this._artboardBar.classList[isArtboardEditing ? 'add' : 'remove']('editing');
    }
  }

  _getThumbnailUrl(obj) {
    if (!obj) {
      return null;
    }
    const sig = getThumbnailSignature(obj);
    const cached = this._thumbCache.get(obj);
    if (cached && cached.sig === sig) {
      return cached.url;
    }
    const url = renderObjectThumbnailUrl(obj);
    this._thumbCache.set(obj, { sig, url });

    return url;
  }

  _getLayerLabel(obj, idx) {
    if (obj.layerName) {
      return obj.layerName;
    }
    const { type } = obj;
    if (type === 'i-text' || type === 'text') {
      const text = obj.text ? obj.text.substring(0, 12) : '';

      return text ? `"${text}"` : `${this._localize('Text', 'Text')} ${idx}`;
    }

    const prefixKey = LAYER_LABEL_PREFIX_MAP[type] || 'Layer';

    return `${this._localize(prefixKey, prefixKey)} ${idx}`;
  }

  _localize(key, fallback) {
    if (this.locale && this.locale.localize) {
      return this.locale.localize(key);
    }

    return fallback;
  }

  /**
   * Refresh layer list, properties bar, and artboard footer from canvas
   */
  // eslint-disable-next-line complexity
  refresh() {
    const canvas = this._list && this.actions.getCanvas ? this.actions.getCanvas() : null;
    if (!canvas) {
      return;
    }

    const editContext = this._getEditContext();
    const editingLayerId =
      editContext && editContext.scope === 'layer' && editContext.targetId
        ? String(editContext.targetId)
        : null;

    const active = canvas.getActiveObject();
    if (editingLayerId) {
      this._selectedIds = new Set([editingLayerId]);
    } else if (editContext && editContext.scope === 'artboard') {
      this._selectedIds.clear();
    } else if (active && isManageableLayerObject(active)) {
      if (active.type === 'activeSelection' && active.getObjects) {
        this._selectedIds = new Set(active.getObjects().map((o) => getObjectId(o)));
      } else {
        this._selectedIds = new Set([getObjectId(active)]);
      }
    }

    const localize = (key, fallback) => this._localize(key, fallback);
    this._entries = buildLayerEntries(canvas.getObjects(), (o, i) => this._getLayerLabel(o, i));

    let html = this._entries
      .map((entry) =>
        buildLayerItemHtml({
          entry,
          isActive: this._selectedIds.has(String(entry.id)),
          isEditing: Boolean(editingLayerId && String(entry.id) === editingLayerId),
          thumbUrl: this._getThumbnailUrl(entry.obj),
          localize,
        })
      )
      .join('');

    const legacyBg = this.actions.getCanvasImage ? this.actions.getCanvasImage() : null;
    const isLegacyDetachedBg = legacyBg && (!canvas.contains || !canvas.contains(legacyBg));
    const bgImage = canvas.backgroundImage || (isLegacyDetachedBg ? legacyBg : null);
    if (bgImage) {
      const bgLabel = localize('Background', '画布底图');
      html += buildBackgroundItemHtml(bgImage, bgLabel, localize);
    }

    if (this._lastRenderedHtml !== html) {
      this._list.innerHTML = html;
      this._lastRenderedHtml = html;
    }

    if (active) {
      const [firstId] = Array.from(this._selectedIds);
      if (firstId) {
        this._updatePropsFromTarget(firstId);
      }
    }
    this._syncArtboardBar();
    this._setPropsBarEnabled(this._selectedIds.size > 0);
  }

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
      if (this.actions.offEditContextChange) {
        this.actions.offEditContextChange(this._canvasListeners.onEditContextChange);
      }
      this._canvasEventsAttached = false;
      this._canvasListeners = null;
    }
    this._hideContextMenu();
    this._list = null;
    this._lastRenderedHtml = null;
    this._entries = [];
    this.container = null;
    this.paletteElement = null;
  }
}

export default Layer;
