import Colorpicker from '@/ui/tools/colorpicker';
import Submenu from '@/ui/submenuBase';
import templateHtml from '@/ui/template/submenu/stitch';
import { assignmentForDestroy } from '@/util';
import { eventNames, selectorNames } from '@/consts';

const MIN_GAP = 0;
const MAX_GAP = 200;
const MIN_BORDER_WIDTH = 0;
const MAX_BORDER_WIDTH = 300;
const DEFAULT_BORDER_COLOR = '#ffbb3b';
const VALID_SIZE_MODES = ['matchFirst', 'cropToMin', 'none'];
const ALIGN_TO_TRIM_AXIS = {
  left: 'horizontal',
  centerX: 'horizontal',
  right: 'horizontal',
  top: 'vertical',
  centerY: 'vertical',
  bottom: 'vertical',
};

function clampInt(value, min, max) {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    return min;
  }

  return Math.max(min, Math.min(max, parsed));
}

function clampGap(value) {
  return clampInt(value, MIN_GAP, MAX_GAP);
}

function clampBorderWidth(value) {
  return clampInt(value, MIN_BORDER_WIDTH, MAX_BORDER_WIDTH);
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
    this._lastStitchDirection = null;
    this._borderOptions = {
      stroke: DEFAULT_BORDER_COLOR,
      strokeWidth: MIN_BORDER_WIDTH,
    };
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
      borderGroup: this.selector('.tie-stitch-border-group'),
      borderWidthInput: this.selector('.tie-stitch-border-width-input'),
      borderColorpicker: new Colorpicker(this.selector('.tie-stitch-border-color'), {
        defaultColor: DEFAULT_BORDER_COLOR,
        toggleDirection: this.toggleDirection,
        usageStatistics: this.usageStatistics,
        label: '',
      }),
    };

    this.colorPickerControls.push(this._els.borderColorpicker);
    this.colorPickerInputBoxes = [];
    const borderColorInput = this._els.borderColorpicker.colorpickerElement.querySelector(
      selectorNames.COLOR_PICKER_INPUT_BOX
    );
    if (borderColorInput) {
      this.colorPickerInputBoxes.push(borderColorInput);
    }
  }

  /**
   * Executed when the stitch menu starts.
   */
  changeStartMode() {
    this._preferredTrimAxis = null;
    this._lastStitchDirection = null;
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
    this._lastStitchDirection = null;
    this._detachCanvasEvents();
  }

  /**
   * Return persistent stitch parameters
   * @returns {{sizeMode: string, normalize: boolean, gap: number, borderWidth: number, borderColor: string}}
   */
  getPersistentConfig() {
    const rawMode = this._els.sizeModeSelect ? this._els.sizeModeSelect.value : 'matchFirst';
    const sizeMode = VALID_SIZE_MODES.indexOf(rawMode) > -1 ? rawMode : 'matchFirst';

    return {
      sizeMode,
      normalize: sizeMode === 'matchFirst',
      gap: clampGap(this._els.gapInput ? this._els.gapInput.value : 0),
      borderWidth: clampBorderWidth(this._borderOptions.strokeWidth),
      borderColor: this._borderOptions.stroke || DEFAULT_BORDER_COLOR,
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
    if (config && typeof config.borderWidth === 'number') {
      const width = clampBorderWidth(config.borderWidth);
      this._borderOptions.strokeWidth = width;
      if (this._els.borderWidthInput) {
        this._els.borderWidthInput.value = String(width);
      }
    }
    if (config && typeof config.borderColor === 'string' && config.borderColor) {
      this._borderOptions.stroke = config.borderColor;
      if (this._els.borderColorpicker) {
        this._els.borderColorpicker.color = config.borderColor;
      }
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
    this.eventHandler.onGapKeyDown = this._onGapKeyDown.bind(this);
    this.eventHandler.onGapFocus = this._onStartEditingInputBox.bind(this);
    this.eventHandler.onGapBlur = this._onGapBlur.bind(this);
    this.eventHandler.onBorderWidthInput = this._onBorderWidthInput.bind(this);
    this.eventHandler.onBorderWidthChange = this._onBorderWidthChange.bind(this);
    this.eventHandler.onBorderWidthKeyDown = this._onBorderWidthKeyDown.bind(this);
    this.eventHandler.onBorderWidthFocus = this._onStartEditingInputBox.bind(this);
    this.eventHandler.onBorderWidthBlur = this._onBorderWidthBlur.bind(this);
    this.eventHandler.onBorderColorChange = this._changeBorderColorHandler.bind(this);
    this.eventHandler.onColorPickerChangeShow = this.colorPickerChangeShow.bind(this);
    this.eventHandler.onColorInputFocus = this._onStartEditingInputBox.bind(this);
    this.eventHandler.onColorInputBlur = this._onStopEditingInputBox.bind(this);

    if (this._els.root) {
      this._els.root.addEventListener('click', this.eventHandler.onClick);
    }
    if (this._els.sizeModeSelect) {
      this._els.sizeModeSelect.addEventListener('change', this.eventHandler.onConfigChange);
    }
    if (this._els.gapInput) {
      this._els.gapInput.addEventListener('change', this.eventHandler.onConfigChange);
      this._els.gapInput.addEventListener('keydown', this.eventHandler.onGapKeyDown);
      this._els.gapInput.addEventListener('focus', this.eventHandler.onGapFocus);
      this._els.gapInput.addEventListener('blur', this.eventHandler.onGapBlur);
    }
    if (this._els.borderWidthInput) {
      this._els.borderWidthInput.addEventListener('input', this.eventHandler.onBorderWidthInput);
      this._els.borderWidthInput.addEventListener('change', this.eventHandler.onBorderWidthChange);
      this._els.borderWidthInput.addEventListener(
        'keydown',
        this.eventHandler.onBorderWidthKeyDown
      );
      this._els.borderWidthInput.addEventListener('focus', this.eventHandler.onBorderWidthFocus);
      this._els.borderWidthInput.addEventListener('blur', this.eventHandler.onBorderWidthBlur);
    }
    this._els.borderColorpicker.on('change', this.eventHandler.onBorderColorChange);
    this._els.borderColorpicker.on('changeShow', this.eventHandler.onColorPickerChangeShow);
    this.colorPickerInputBoxes.forEach((inputBox) => {
      inputBox.addEventListener(eventNames.FOCUS, this.eventHandler.onColorInputFocus);
      inputBox.addEventListener(eventNames.BLUR, this.eventHandler.onColorInputBlur);
    });
  }

  /**
   * Synchronize scope badge and button disabled states with current canvas state
   */
  syncState() {
    const ctx =
      this._actions && this._actions.getStitchContext
        ? this._actions.getStitchContext()
        : {
            selectedCount: 0,
            selectedImageCount: 0,
            imageCount: 0,
            manageableCount: 0,
            borderStatus: null,
          };

    const canStitch = ctx.selectedCount >= 2 || ctx.imageCount >= 2;
    const canAlign = ctx.selectedCount >= 1 || ctx.manageableCount >= 1;
    const canBorder = (ctx.selectedImageCount || 0) >= 1;

    this._updateScopeBadge(ctx, canStitch);
    this._setButtonsDisabled('[data-stitch]', !canStitch);
    this._setButtonsDisabled('[data-align]', !canAlign);
    this._syncBorderControls(canBorder, ctx.borderStatus);
    this._syncTrimOverlapButton();
  }

  /**
   * Destroys the instance.
   */
  destroy() {
    this._detachCanvasEvents();
    this._removeEvent();
    this._els.borderColorpicker.destroy();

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
      [this._els.gapInput, 'keydown', this.eventHandler.onGapKeyDown],
      [this._els.gapInput, 'focus', this.eventHandler.onGapFocus],
      [this._els.gapInput, 'blur', this.eventHandler.onGapBlur],
      [this._els.borderWidthInput, 'input', this.eventHandler.onBorderWidthInput],
      [this._els.borderWidthInput, 'change', this.eventHandler.onBorderWidthChange],
      [this._els.borderWidthInput, 'keydown', this.eventHandler.onBorderWidthKeyDown],
      [this._els.borderWidthInput, 'focus', this.eventHandler.onBorderWidthFocus],
      [this._els.borderWidthInput, 'blur', this.eventHandler.onBorderWidthBlur],
    ];
    pairs.forEach(([el, eventName, handler]) => {
      if (el && handler) {
        el.removeEventListener(eventName, handler);
      }
    });
    this._els.borderColorpicker.off();
    this.colorPickerInputBoxes.forEach((inputBox) => {
      inputBox.removeEventListener(eventNames.FOCUS, this.eventHandler.onColorInputFocus);
      inputBox.removeEventListener(eventNames.BLUR, this.eventHandler.onColorInputBlur);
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
   * Handle Enter key on gap input to apply stitch spacing immediately
   * @param {KeyboardEvent} event - Keydown event
   * @private
   */
  _onGapKeyDown(event) {
    if (event.key !== 'Enter' && event.keyCode !== 13) {
      return;
    }
    event.preventDefault();
    this._onConfigChange();
    this._applyGapImmediately();
  }

  /**
   * Re-stitch immediately using the current gap and last stitch direction
   * @private
   */
  _applyGapImmediately() {
    if (!this._actions || !this._actions.stitchLayers) {
      return;
    }
    const ctx = this._actions.getStitchContext
      ? this._actions.getStitchContext()
      : { selectedCount: 0, imageCount: 0 };
    if (ctx.selectedCount < 2 && ctx.imageCount < 2) {
      return;
    }
    const { sizeMode, gap } = this.getPersistentConfig();
    const direction = this._lastStitchDirection || 'horizontal';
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
   * Preview border width while typing
   * @private
   */
  _onBorderWidthInput() {
    if (!this._els.borderWidthInput || this._els.borderWidthInput.value === '') {
      return;
    }
    this._applyBorderWidth(this._els.borderWidthInput.value, true, false);
  }

  /**
   * Commit border width on change
   * @private
   */
  _onBorderWidthChange() {
    if (!this._els.borderWidthInput) {
      return;
    }
    this._applyBorderWidth(this._els.borderWidthInput.value, false, true);
  }

  /**
   * Commit border width immediately on Enter
   * @param {KeyboardEvent} event - Keydown event
   * @private
   */
  _onBorderWidthKeyDown(event) {
    if (event.key !== 'Enter' && event.keyCode !== 13) {
      return;
    }
    event.preventDefault();
    this._onBorderWidthChange();
  }

  /**
   * Sanitize border width input on blur
   * @private
   */
  _onBorderWidthBlur() {
    if (this._els.borderWidthInput) {
      this._els.borderWidthInput.value = String(clampBorderWidth(this._els.borderWidthInput.value));
    }
    this._onStopEditingInputBox();
  }

  /**
   * Apply border stroke width to selected image layers
   * @param {string|number} value - Stroke width
   * @param {boolean} isSilent - Whether execution is preview-only
   * @param {boolean} sanitizeInput - Whether to normalize input element value
   * @private
   */
  _applyBorderWidth(value, isSilent, sanitizeInput) {
    const strokeWidth = clampBorderWidth(value);
    if (sanitizeInput && this._els.borderWidthInput) {
      this._els.borderWidthInput.value = String(strokeWidth);
    }
    this._borderOptions.strokeWidth = strokeWidth;
    if (this._actions && this._actions.setImageBorder) {
      this._actions.setImageBorder(
        {
          strokeWidth,
          stroke: this._borderOptions.stroke || 'transparent',
        },
        isSilent
      );
    }
    this.fire('toolConfigChanged', this.getPersistentConfig());
  }

  /**
   * Handle border colorpicker changes
   * @param {string} color - Border stroke color
   * @private
   */
  _changeBorderColorHandler(color) {
    const resolvedColor = color || 'transparent';
    this._borderOptions.stroke = resolvedColor;
    if (this._actions && this._actions.setImageBorder) {
      this._actions.setImageBorder(
        {
          stroke: resolvedColor,
          strokeWidth: this._borderOptions.strokeWidth,
        },
        false
      );
    }
    this.fire('toolConfigChanged', this.getPersistentConfig());
  }

  /**
   * Sync border controls availability and displayed values from current selection
   * @param {boolean} canBorder - Whether at least one image layer is selected
   * @param {Object|null} borderStatus - Border status from first selected image
   * @private
   */
  _syncBorderControls(canBorder, borderStatus) {
    if (this._els.borderGroup) {
      this._els.borderGroup.setAttribute('aria-disabled', canBorder ? 'false' : 'true');
      this._els.borderGroup.classList[canBorder ? 'remove' : 'add']('disabled');
    }
    if (borderStatus) {
      const nextWidth = clampBorderWidth(borderStatus.strokeWidth || 0);
      this._borderOptions.strokeWidth = nextWidth;
      if (this._els.borderWidthInput) {
        this._els.borderWidthInput.value = String(nextWidth);
      }
      if (borderStatus.stroke) {
        this._borderOptions.stroke = borderStatus.stroke;
        this._els.borderColorpicker.color = borderStatus.stroke;
      }
    }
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
    this._lastStitchDirection = direction;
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
