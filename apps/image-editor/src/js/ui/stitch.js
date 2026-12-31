import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/stitch';
import { assignmentForDestroy } from '@/util';

const MIN_GAP = 0;
const MAX_GAP = 200;

function clampGap(value) {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    return MIN_GAP;
  }

  return Math.max(MIN_GAP, Math.min(MAX_GAP, parsed));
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
    this._boundSyncState = () => this.syncState();

    this._els = {
      root: this.selector('.tie-stitch-submenu'),
      scopeBadge: this.selector('.tie-stitch-scope-badge'),
      normalizeInput: this.selector('.tie-stitch-normalize-input'),
      gapInput: this.selector('.tie-stitch-gap-input'),
    };
  }

  /**
   * Executed when the stitch menu starts.
   */
  changeStartMode() {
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
    this._detachCanvasEvents();
  }

  /**
   * Return persistent stitch parameters
   * @returns {{normalize: boolean, gap: number}}
   */
  getPersistentConfig() {
    return {
      normalize: Boolean(this._els.normalizeInput && this._els.normalizeInput.checked),
      gap: clampGap(this._els.gapInput ? this._els.gapInput.value : 0),
    };
  }

  /**
   * Restore persistent stitch parameters
   * @param {Object} config - Saved config
   */
  setPersistentConfig(config) {
    if (!config || typeof config !== 'object') {
      return;
    }
    const { normalizeInput, gapInput } = this._els;
    if (normalizeInput && typeof config.normalize === 'boolean') {
      normalizeInput.checked = config.normalize;
    }
    if (gapInput && typeof config.gap === 'number') {
      gapInput.value = String(clampGap(config.gap));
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
    if (this._els.normalizeInput) {
      this._els.normalizeInput.addEventListener('change', this.eventHandler.onConfigChange);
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
      [this._els.normalizeInput, 'change', this.eventHandler.onConfigChange],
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
      'object:added': this._boundSyncState,
      'object:removed': this._boundSyncState,
      'object:modified': this._boundSyncState,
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
        'object:added': this._boundSyncState,
        'object:removed': this._boundSyncState,
        'object:modified': this._boundSyncState,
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
   * Execute stitch action for a button if enabled
   * @param {HTMLElement} btn - Stitch button element
   * @private
   */
  _triggerStitch(btn) {
    if (btn.getAttribute('aria-disabled') === 'true' || !this._actions.stitchLayers) {
      return;
    }
    const direction = btn.getAttribute('data-stitch');
    const { normalize, gap } = this.getPersistentConfig();
    this._actions
      .stitchLayers({
        direction,
        normalize: normalize ? 'matchFirst' : 'none',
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
    this._actions.alignLayers(alignType).then(() => this.syncState());
  }

  /**
   * Handle click on stitch or align action buttons
   * @param {MouseEvent} event - Click event
   * @private
   */
  _onSubmenuClick(event) {
    const stitchBtn = event.target.closest('[data-stitch]');
    if (stitchBtn) {
      this._triggerStitch(stitchBtn);

      return;
    }

    const alignBtn = event.target.closest('[data-align]');
    if (alignBtn) {
      this._triggerAlign(alignBtn);
    }
  }
}

export default Stitch;
