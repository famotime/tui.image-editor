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
  const matchSizeLabel = locale.localize('Match Size');
  const gapLabel = locale.localize('Gap');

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
      </li>
      <li class="tui-image-editor-partition" role="separator" aria-orientation="vertical">
        <div></div>
      </li>
      <li class="tie-stitch-options-group">
        <label class="tie-stitch-opt-check">
          <input type="checkbox" class="tie-stitch-normalize-input" checked />
          <span>${matchSizeLabel}</span>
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
    </ul>
  `;
};
