import { layerIcons } from '@/ui/icons/layerIcons';

const LABEL_ENTRIES = [
  ['addImageText', 'Add Image', '添加图片'],
  ['fitCanvasText', 'Fit Canvas', '贴合图层'],
  ['blendModeText', 'Blend Mode', '混合模式'],
  ['opacityText', 'Opacity', '不透明度'],
  ['bringToFrontText', 'Bring To Front', '置顶'],
  ['bringForwardText', 'Bring Forward', '上移一层'],
  ['sendBackwardText', 'Send Backward', '下移一层'],
  ['sendToBackText', 'Send To Back', '置底'],
  ['duplicateText', 'Duplicate', '复制图层'],
  ['groupText', 'Group', '编组'],
  ['ungroupText', 'Ungroup', '取消编组'],
  ['mergeDownText', 'Merge Down', '向下合并'],
  ['mergeVisibleText', 'Merge Visible', '合并可见图层'],
  ['cropContentText', 'Crop Content', '调整显示内容'],
  ['deleteText', 'Delete Layer', '删除图层'],
  ['canvasText', 'Canvas', '画板'],
  ['editCanvasSizeText', 'Edit Canvas Size', '编辑画板尺寸'],
  ['transparentText', 'Transparent', '透明'],
  ['whiteText', 'White', '白色'],
  ['blackText', 'Black', '黑色'],
  ['customBgText', 'Custom Background', '自定义背景色'],
  ['confirmText', 'OK', '确定'],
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
  const labels = resolveLayerLabels(locale);

  return `
    <div class="tui-image-editor-layer-panel">
      <div class="tie-layer-toolbar">
        <label class="tie-layer-add-btn" tooltip-content="${labels.addImageText}">
          <input type="file" class="tie-layer-add-input" accept="image/*" multiple title="" />
          <span class="tie-layer-add-icon">${layerIcons.plus}</span>
          <span class="tie-layer-add-text">${labels.addImageText}</span>
        </label>
        <div class="tie-layer-tools">
          <button type="button" class="tie-layer-tool-btn tie-layer-fit-btn" tooltip-content="${labels.fitCanvasText}" aria-label="${labels.fitCanvasText}">
            ${layerIcons.fitCanvas}
          </button>
        </div>
      </div>

      <div class="tie-layer-props-wrap">
        <select class="tie-layer-blend-select" tooltip-content="${labels.blendModeText}" aria-label="${labels.blendModeText}">
          <option value="source-over">正常</option>
          <option value="multiply">正片叠底</option>
          <option value="screen">滤色</option>
          <option value="overlay">叠加</option>
          <option value="darken">变暗</option>
          <option value="lighten">变亮</option>
        </select>
        <div class="tie-layer-opacity-wrap">
          <input type="range" class="tie-layer-opacity-range" min="0" max="100" value="100" tooltip-content="${labels.opacityText}" aria-label="${labels.opacityText}" />
          <span class="tie-layer-opacity-val">100%</span>
        </div>
      </div>

      <div class="tie-layer-list-container">
        <ul class="tie-layer-list"></ul>
      </div>

      <div class="tie-layer-artboard-bar">
        <button type="button" class="tie-layer-artboard-size-btn" tooltip-content="${labels.editCanvasSizeText}" aria-label="${labels.editCanvasSizeText}">
          <span class="tie-layer-artboard-label">${labels.canvasText}</span>
          <span class="tie-layer-artboard-size-text">0 × 0</span>
        </button>
        <div class="tie-layer-artboard-bg-group">
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-transparent active" data-bg="transparent" tooltip-content="${labels.transparentText}" aria-label="${labels.transparentText}"></button>
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-white" data-bg="#ffffff" tooltip-content="${labels.whiteText}" aria-label="${labels.whiteText}"></button>
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-black" data-bg="#000000" tooltip-content="${labels.blackText}" aria-label="${labels.blackText}"></button>
          <input type="color" class="tie-artboard-bg-picker" value="#ffffff" tooltip-content="${labels.customBgText}" aria-label="${labels.customBgText}" />
        </div>
      </div>

      <div class="tie-layer-artboard-edit" style="display:none;">
        <input type="number" class="tie-artboard-w-input" min="1" value="800" />
        <span>×</span>
        <input type="number" class="tie-artboard-h-input" min="1" value="600" />
        <button type="button" class="tie-artboard-apply-btn" tooltip-content="${labels.confirmText}">${labels.confirmText}</button>
      </div>

      <ul class="tie-layer-context-menu" popover="manual" style="display:none;">
        <li class="tie-ctx-item" data-ctx="cropContent">${labels.cropContentText}</li>
        <li class="tie-ctx-divider"></li>
        <li class="tie-ctx-item" data-ctx="top">${labels.bringToFrontText}</li>
        <li class="tie-ctx-item" data-ctx="up">${labels.bringForwardText}</li>
        <li class="tie-ctx-item" data-ctx="down">${labels.sendBackwardText}</li>
        <li class="tie-ctx-item" data-ctx="bottom">${labels.sendToBackText}</li>
        <li class="tie-ctx-divider"></li>
        <li class="tie-ctx-item" data-ctx="clone">${labels.duplicateText}</li>
        <li class="tie-ctx-item" data-ctx="group">${labels.groupText}</li>
        <li class="tie-ctx-item" data-ctx="ungroup">${labels.ungroupText}</li>
        <li class="tie-ctx-item" data-ctx="mergeDown">${labels.mergeDownText}</li>
        <li class="tie-ctx-item" data-ctx="mergeVisible">${labels.mergeVisibleText}</li>
        <li class="tie-ctx-divider"></li>
        <li class="tie-ctx-item tie-ctx-danger" data-ctx="delete">${labels.deleteText}</li>
      </ul>
    </div>
  `;
};
