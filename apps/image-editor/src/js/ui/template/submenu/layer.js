import { layerIcons } from '@/ui/icons/layerIcons';

const LABEL_ENTRIES = [
  ['addImageText', 'Add Image', '添加图片'],
  ['bringToFrontText', 'Bring To Front', '置顶'],
  ['bringForwardText', 'Bring Forward', '上移一层'],
  ['sendBackwardText', 'Send Backward', '下移一层'],
  ['sendToBackText', 'Send To Back', '置底'],
  ['duplicateText', 'Duplicate', '复制图层'],
  ['deleteText', 'Delete', '删除图层'],
  ['opacityText', 'Opacity', '不透明度'],
];

/**
 * Resolve localized layer panel labels with Chinese fallbacks
 * @param {Object} [locale] - Locale helper instance
 * @returns {Object}
 */
function resolveLayerLabels(locale) {
  return LABEL_ENTRIES.reduce((acc, [prop, key, fallback]) => {
    acc[prop] = (locale && locale.localize(key)) || fallback;

    return acc;
  }, {});
}

export default ({ locale }) => {
  const {
    addImageText,
    bringToFrontText,
    bringForwardText,
    sendBackwardText,
    sendToBackText,
    duplicateText,
    deleteText,
    opacityText,
  } = resolveLayerLabels(locale);

  return `
    <div class="tui-image-editor-layer-panel">
      <div class="tie-layer-toolbar">
        <label class="tie-layer-add-btn" tooltip-content="${addImageText}">
          <input type="file" class="tie-layer-add-input" accept="image/*" title="" />
          <span class="tie-layer-add-icon">${layerIcons.plus}</span>
          <span class="tie-layer-add-text">${addImageText}</span>
        </label>
        <div class="tie-layer-tools">
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-top" tooltip-content="${bringToFrontText}">${layerIcons.bringToFront}</button>
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-up" tooltip-content="${bringForwardText}">${layerIcons.bringForward}</button>
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-down" tooltip-content="${sendBackwardText}">${layerIcons.sendBackward}</button>
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-bottom" tooltip-content="${sendToBackText}">${layerIcons.sendToBack}</button>
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-clone" tooltip-content="${duplicateText}">${layerIcons.duplicate}</button>
          <button type="button" class="tie-layer-tool-btn tie-layer-btn-delete" tooltip-content="${deleteText}">${layerIcons.trash}</button>
        </div>
      </div>
      <div class="tie-layer-opacity-wrap">
        <span class="tie-layer-opacity-label">${opacityText}</span>
        <input type="range" class="tie-layer-opacity-range" min="0" max="100" value="100" />
        <span class="tie-layer-opacity-val">100%</span>
      </div>
      <div class="tie-layer-list-container">
        <ul class="tie-layer-list"></ul>
      </div>
    </div>
  `;
};
