const ALIGN_ITEMS = [
  ['left', 'Align Left', 'align-left'],
  ['centerX', 'Align Center', 'align-center-x'],
  ['right', 'Align Right', 'align-right'],
  ['top', 'Align Top', 'align-top'],
  ['centerY', 'Align Middle', 'align-center-y'],
  ['bottom', 'Align Bottom', 'align-bottom'],
];

/**
 * @param {Object} submenuInfo - submenu info for make template
 *   @param {Locale} locale - Translate text
 *   @param {Function} makeSvgIcon - svg icon generator
 * @returns {string}
 */
export default ({ locale, makeSvgIcon }) => {
  const stitchLabel = locale.localize('Stitch');
  const alignLabel = locale.localize('Align');
  const horizontalLabel = locale.localize('Horizontal Stitch');
  const verticalLabel = locale.localize('Vertical Stitch');
  const sizeModeLabel = locale.localize('Size Mode');
  const scaleToFitLabel = locale.localize('Scale to Fit');
  const cropShortEdgeLabel = locale.localize('Crop Short Edge');
  const keepOriginalLabel = locale.localize('Keep Original');
  const trimButtonLabel = locale.localize('Trim');
  const trimShortEdgeLabel = locale.localize('Trim to Short Edge');
  const gapLabel = locale.localize('Gap');
  const borderLabel = locale.localize('Border');
  const borderColorLabel = locale.localize('Border Color');

  const alignButtonsHtml = ALIGN_ITEMS.map(([type, labelKey, iconName]) => {
    const label = locale.localize(labelKey);

    return `
      <button
        type="button"
        class="tui-image-editor-button tie-align-btn"
        data-align="${type}"
        tooltip-content="${label}"
        aria-label="${label}"
      >
        <div aria-hidden="true">${makeSvgIcon(['normal', 'active'], iconName, true)}</div>
      </button>
    `;
  }).join('');

  return `
    <ul class="tui-image-editor-submenu-item tie-stitch-submenu" role="toolbar" aria-label="${stitchLabel}">
      <li class="tui-image-editor-scope-badge tie-stitch-scope-badge" data-scope="layer" role="status" aria-live="polite"></li>
      <li class="tie-stitch-action-group" role="group" aria-label="${stitchLabel}">
        <button
          type="button"
          class="tui-image-editor-button tie-stitch-action-btn tie-stitch-horizontal"
          data-stitch="horizontal"
          tooltip-content="${horizontalLabel}"
          aria-label="${horizontalLabel}"
        >
          <div aria-hidden="true">${makeSvgIcon(
            ['normal', 'active'],
            'stitch-horizontal',
            true
          )}</div>
          <label>${horizontalLabel}</label>
        </button>
        <button
          type="button"
          class="tui-image-editor-button tie-stitch-action-btn tie-stitch-vertical"
          data-stitch="vertical"
          tooltip-content="${verticalLabel}"
          aria-label="${verticalLabel}"
        >
          <div aria-hidden="true">${makeSvgIcon(
            ['normal', 'active'],
            'stitch-vertical',
            true
          )}</div>
          <label>${verticalLabel}</label>
        </button>
        <button
          type="button"
          class="tui-image-editor-button tie-trim-overlap-btn"
          data-trim-overlap="true"
          tooltip-content="${trimShortEdgeLabel}"
          aria-label="${trimShortEdgeLabel}"
        >
          <div aria-hidden="true">${makeSvgIcon(['normal', 'active'], 'trim-overlap', true)}</div>
          <label>${trimButtonLabel}</label>
        </button>
      </li>
      <li class="tui-image-editor-partition" role="separator" aria-orientation="vertical">
        <div></div>
      </li>
      <li class="tie-stitch-options-group">
        <label class="tie-stitch-opt-mode">
          <span>${sizeModeLabel}</span>
          <select class="tie-stitch-size-mode-select" aria-label="${sizeModeLabel}">
            <option value="matchFirst" selected>${scaleToFitLabel}</option>
            <option value="cropToMin">${cropShortEdgeLabel}</option>
            <option value="none">${keepOriginalLabel}</option>
          </select>
        </label>
        <label class="tie-stitch-opt-gap">
          <span>${gapLabel}</span>
          <input type="number" class="tie-stitch-gap-input" min="0" max="200" value="0" aria-label="${gapLabel}" />
          <span class="tie-stitch-gap-unit">px</span>
        </label>
      </li>
      <li class="tui-image-editor-partition" role="separator" aria-orientation="vertical">
        <div></div>
      </li>
      <li class="tie-stitch-align-group" role="group" aria-label="${alignLabel}">
        ${alignButtonsHtml}
      </li>
      <li class="tui-image-editor-partition" role="separator" aria-orientation="vertical">
        <div></div>
      </li>
      <li class="tie-stitch-border-group" role="group" aria-label="${borderLabel}">
        <span class="tie-stitch-border-label">${borderLabel}</span>
        <div
          class="tie-stitch-border-color"
          tooltip-content="${borderColorLabel}"
          aria-label="${borderColorLabel}"
        ></div>
        <label class="tie-stitch-opt-border-width">
          <input
            type="number"
            class="tie-stitch-border-width-input"
            min="0"
            max="300"
            value="0"
            aria-label="${borderLabel}"
          />
          <span class="tie-stitch-gap-unit">px</span>
        </label>
      </li>
    </ul>
  `;
};
