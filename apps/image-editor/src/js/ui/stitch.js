import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/stitch';
import { assignmentForDestroy } from '@/util';

const MIN_GAP = 0;
const MAX_GAP = 200;
const VALID_SIZE_MODES = ['matchFirst', 'cropToMin', 'none'];
const ALIGN_TO_TRIM_AXIS = {
  left: 'horizontal',
  centerX: 'horizontal',
  right: 'horizontal',
  top: 'vertical',
  centerY: 'vertical',
  bottom: 'vertical',
};

function clampGap(value) {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    return MIN_GAP;
  }

  return Math.max(MIN_GAP, Math.min(MAX_GAP, parsed));
}

function normalizeSizeMode(config) {
  if (!config || typeof config !== 'object') {
    return null;
  }
  if (VALID_SIZE_MODES.indexOf(config.sizeMode) > -1) {
    return config.sizeMode;
  }
  if (typeof config.normalize === 'boolean') {
    return config.normalize ? 'matchFirst' : 'none';
  }

  return null;
}

/**
 * Stitch ui class
 * @class
 * @ignore
 */
class Stitch extends Submenu {
  constructor(subMenuElement, { locale, makeSvgIcon, menuBarPosition, usageStatistics }) {
    super(subMenuElement, {
      locale,
      name: 'stitch',
      makeSvgIcon,
      menuBarPosition,
      templateHtml,
      usageStatistics,
    });

    this._actions = null;
    this._canvasListenersAttached = false;
    this._preferredTrimAxis = null;
    this._boundSyncState = () => this.syncState();
    this._boundManualCanvasChange = () => {
      this._preferredTrimAxis = null;
      this.syncState();
    };

    this._els = {
      root: this.selector('.tie-stitch-submenu'),
      scopeBadge: this.selector('.tie-stitch-scope-badge'),
      sizeModeSelect: this.selector('.tie-stitch-size-mode-select'),
      gapInput: this.selector('.tie-stitch-gap-input'),
      trimBtn: this.selector('.tie-trim-overlap-btn'),
    };
  }

  /**
   * Executed when the stitch menu starts.
   */
  changeStartMode() {
    this._preferredTrimAxis = null;
    if (this._actions) {
      if (this._actions.stopDrawingMode) {
        this._actions.stopDrawingMode();
      }
      if (this._actions.modeChange) {
        this._actions.modeChange('stitch');
      }
      if (this._actions.prepareSelection) {
        this._actions.prepareSelection();
      }
    }
    this._attachCanvasEvents();
    this.syncState();
  }

  /**
   * Executed when leaving the stitch menu.
   */
  changeStandbyMode() {
    this._preferredTrimAxis = null;
    this._detachCanvasEvents();
  }

  /**
   * Return persistent stitch parameters
   * @returns {{sizeMode: string, normalize: boolean, gap: number}}
   */
  getPersistentConfig() {
    const rawMode = this._els.sizeModeSelect ? this._els.sizeModeSelect.value : 'matchFirst';
    const sizeMode = VALID_SIZE_MODES.indexOf(rawMode) > -1 ? rawMode : 'matchFirst';

    return {
      sizeMode,
      normalize: sizeMode === 'matchFirst',
      gap: clampGap(this._els.gapInput ? this._els.gapInput.value : 0),
    };
  }

  /**
   * Restore persistent stitch parameters
   * @param {Object} config - Saved config
   */
  setPersistentConfig(config) {
    const mode = normalizeSizeMode(config);
    if (mode && this._els.sizeModeSelect) {
      this._els.sizeModeSelect.value = mode;
    }
    if (config && typeof config.gap === 'number' && this._els.gapInput) {
      this._els.gapInput.value = String(clampGap(config.gap));
    }
  }

  /**
   * Add event listeners for stitch submenu
   * @param {Object} actions - actions for stitch
   */
  addEvent(actions) {
    this._actions = actions;
    this.eventHandler.onClick = this._onSubmenuClick.bind(this);
    this.eventHandler.onConfigChange = this._onConfigChange.bind(this);
    this.eventHandler.onGapFocus = this._onStartEditingInputBox.bind(this);
    this.eventHandler.onGapBlur = this._onGapBlur.bind(this);

    if (this._els.root) {
      this._els.root.addEventListener('click', this.eventHandler.onClick);
    }
    if (this._els.sizeModeSelect) {
      this._els.sizeModeSelect.addEventListener('change', this.eventHandler.onConfigChange);
    }
    if (this._els.gapInput) {
      this._els.gapInput.addEventListener('change', this.eventHandler.onConfigChange);
      this._els.gapInput.addEventListener('focus', this.eventHandler.onGapFocus);
      this._els.gapInput.addEventListener('blur', this.eventHandler.onGapBlur);
    }
  }

  /**
   * Synchronize scope badge and button disabled states with current canvas state
   */
  syncState() {
    const ctx =
      this._actions && this._actions.getStitchContext
        ? this._actions.getStitchContext()
        : { selectedCount: 0, imageCount: 0, manageableCount: 0 };

    const canStitch = ctx.selectedCount >= 2 || ctx.imageCount >= 2;
    const canAlign = ctx.selectedCount >= 1 || ctx.manageableCount >= 1;

    this._updateScopeBadge(ctx, canStitch);
    this._setButtonsDisabled('[data-stitch]', !canStitch);
    this._setButtonsDisabled('[data-align]', !canAlign);
    this._syncTrimOverlapButton();
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._detachCanvasEvents();
    this._removeEvent();

    assignmentForDestroy(this);
  }

  /**
   * Remove DOM listeners
   * @private
   */
  _removeEvent() {
    const pairs = [
      [this._els.root, 'click', this.eventHandler.onClick],
      [this._els.sizeModeSelect, 'change', this.eventHandler.onConfigChange],
      [this._els.gapInput, 'change', this.eventHandler.onConfigChange],
      [this._els.gapInput, 'focus', this.eventHandler.onGapFocus],
      [this._els.gapInput, 'blur', this.eventHandler.onGapBlur],
    ];
    pairs.forEach(([el, eventName, handler]) => {
      if (el && handler) {
        el.removeEventListener(eventName, handler);
      }
    });
  }

  /**
   * Attach canvas selection/object listeners while stitch submenu is active
   * @private
   */
  _attachCanvasEvents() {
    if (this._canvasListenersAttached || !this._actions || !this._actions.getCanvas) {
      return;
    }
    const canvas = this._actions.getCanvas();
    if (!canvas || !canvas.on) {
      return;
    }
    this._canvasListenersAttached = true;
    canvas.on({
      'selection:created': this._boundSyncState,
      'selection:updated': this._boundSyncState,
      'selection:cleared': this._boundSyncState,
      'object:added': this._boundManualCanvasChange,
      'object:removed': this._boundManualCanvasChange,
      'object:modified': this._boundManualCanvasChange,
    });
  }

  /**
   * Detach canvas listeners
   * @private
   */
  _detachCanvasEvents() {
    if (!this._canvasListenersAttached || !this._actions || !this._actions.getCanvas) {
      return;
    }
    const canvas = this._actions.getCanvas();
    if (canvas && canvas.off) {
      canvas.off({
        'selection:created': this._boundSyncState,
        'selection:updated': this._boundSyncState,
        'selection:cleared': this._boundSyncState,
        'object:added': this._boundManualCanvasChange,
        'object:removed': this._boundManualCanvasChange,
        'object:modified': this._boundManualCanvasChange,
      });
    }
    this._canvasListenersAttached = false;
  }

  /**
   * Format localized count string with English fallback
   * @param {string} key - Locale key
   * @param {string} fallbackTemplate - English template containing {count}
   * @param {number} count - Layer count
   * @returns {string}
   * @private
   */
  _formatCountLabel(key, fallbackTemplate, count) {
    const localized = this._locale.localize(key);
    const template = localized && localized.indexOf('{count}') > -1 ? localized : fallbackTemplate;

    return template.replace('{count}', String(count));
  }

  /**
   * Update scope indicator badge
   * @param {Object} ctx - Current stitch context
   * @param {boolean} canStitch - Whether stitch actions are available
   * @private
   */
  _updateScopeBadge(ctx, canStitch) {
    const badge = this._els.scopeBadge;
    if (!badge) {
      return;
    }

    if (!canStitch) {
      badge.textContent = this._locale.localize('Need at least 2 images');
      badge.setAttribute('data-scope', 'canvas');

      return;
    }

    if (ctx.selectedCount >= 2) {
      badge.textContent = this._formatCountLabel(
        'Selected layers',
        'Selected: {count} layers',
        ctx.selectedCount
      );
    } else {
      badge.textContent = this._formatCountLabel(
        'All images',
        'All {count} images',
        ctx.imageCount
      );
    }
    badge.setAttribute('data-scope', 'layer');
  }

  /**
   * Toggle aria-disabled and disabled class on matching buttons
   * @param {string} selector - CSS selector
   * @param {boolean} isDisabled - Disabled state
   * @private
   */
  _setButtonsDisabled(selector, isDisabled) {
    if (!this._els.root) {
      return;
    }
    this._els.root.querySelectorAll(selector).forEach((btn) => {
      btn.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
      btn.classList[isDisabled ? 'add' : 'remove']('disabled');
    });
  }

  /**
   * Handle gap input blur (sanitize value and notify editing stopped)
   * @private
   */
  _onGapBlur() {
    if (this._els.gapInput) {
      this._els.gapInput.value = String(clampGap(this._els.gapInput.value));
    }
    this._onStopEditingInputBox();
  }

  /**
   * Persist parameter change
   * @private
   */
  _onConfigChange() {
    if (this._els.gapInput) {
      this._els.gapInput.value = String(clampGap(this._els.gapInput.value));
    }
    this.fire('toolConfigChanged', this.getPersistentConfig());
  }

  /**
   * Build dynamic tooltip text for the short-edge trim button
   * @param {Object} plan - Trim overlap plan
   * @returns {string}
   * @private
   */
  _getTrimTooltip(plan) {
    if (!plan || plan.status === 'insufficient') {
      return this._locale.localize('Need at least 2 images');
    }
    if (plan.status === 'noOverlap') {
      return this._locale.localize('Align images to overlap first');
    }
    if (plan.status === 'alreadyAligned') {
      return this._locale.localize('Images are already aligned');
    }
    const key =
      plan.axis === 'horizontal'
        ? 'Trim excess width to {size}px'
        : 'Trim excess height to {size}px';

    return this._locale.localize(key).replace('{size}', String(plan.targetSize));
  }

  /**
   * Synchronize short-edge trim button availability and preview tooltip
   * @private
   */
  _syncTrimOverlapButton() {
    const btn = this._els.trimBtn;
    if (!btn) {
      return;
    }
    const plan =
      this._actions && this._actions.getTrimOverlapPlan
        ? this._actions.getTrimOverlapPlan(this._preferredTrimAxis)
        : { status: 'insufficient', axis: null, targetSize: 0 };
    const isDisabled = plan.status !== 'ready';
    const tooltip = this._getTrimTooltip(plan);

    btn.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
    btn.classList[isDisabled ? 'add' : 'remove']('disabled');
    btn.setAttribute('tooltip-content', tooltip);
  }

  /**
   * Execute stitch action for a button if enabled
   * @param {HTMLElement} btn - Stitch button element
   * @private
   */
  _triggerStitch(btn) {
    if (btn.getAttribute('aria-disabled') === 'true' || !this._actions.stitchLayers) {
      return;
    }
    const direction = btn.getAttribute('data-stitch');
    const { sizeMode, gap } = this.getPersistentConfig();
    this._preferredTrimAxis = direction === 'vertical' ? 'horizontal' : 'vertical';
    this._actions
      .stitchLayers({
        direction,
        normalize: sizeMode,
        gap,
      })
      .then(() => this.syncState());
  }

  /**
   * Execute align action for a button if enabled
   * @param {HTMLElement} btn - Align button element
   * @private
   */
  _triggerAlign(btn) {
    if (btn.getAttribute('aria-disabled') === 'true' || !this._actions.alignLayers) {
      return;
    }
    const alignType = btn.getAttribute('data-align');
    this._preferredTrimAxis = ALIGN_TO_TRIM_AXIS[alignType] || null;
    this._actions.alignLayers(alignType).then(() => this.syncState());
  }

  /**
   * Execute non-destructive short-edge overlap trim if enabled
   * @param {HTMLElement} btn - Trim button element
   * @private
   */
  _triggerTrimOverlap(btn) {
    if (btn.getAttribute('aria-disabled') === 'true' || !this._actions.trimOverlapLayers) {
      return;
    }
    const axis = this._preferredTrimAxis;
    this._actions.trimOverlapLayers({ axis }).then(() => this.syncState());
  }

  /**
   * Handle click on stitch, align, or trim action buttons
   * @param {MouseEvent} event - Click event
   * @private
   */
  _onSubmenuClick(event) {
    const stitchBtn = event.target.closest('[data-stitch]');
    if (stitchBtn) {
      this._triggerStitch(stitchBtn);

      return;
    }

    const trimBtn = event.target.closest('[data-trim-overlap]');
    if (trimBtn) {
      this._triggerTrimOverlap(trimBtn);

      return;
    }

    const alignBtn = event.target.closest('[data-align]');
    if (alignBtn) {
      this._triggerAlign(alignBtn);
    }
  }
}

export default Stitch;
