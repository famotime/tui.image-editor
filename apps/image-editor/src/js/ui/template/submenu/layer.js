import { layerIcons } from '@/ui/icons/layerIcons';

const LABEL_ENTRIES = [
  ['addImageText', 'Add Image', '添加图片'],
  ['stitchText', 'Stitch', '拼图'],
  ['fitCanvasText', 'Fit Canvas', '贴合图层'],
  ['horizontalStitchText', 'Horizontal Stitch', '横向拼接'],
  ['verticalStitchText', 'Vertical Stitch', '纵向拼接'],
  ['matchSizeText', 'Match Size', '等高/等宽对齐'],
  ['gapText', 'Gap', '间距'],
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
  ['deleteText', 'Delete', '删除图层'],
  ['canvasText', 'Canvas', '画板'],
  ['transparentText', 'Transparent', '透明'],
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
          <input type="file" class="tie-layer-add-input" accept="image/*" title="" />
          <span class="tie-layer-add-icon">${layerIcons.plus}</span>
          <span class="tie-layer-add-text">${labels.addImageText}</span>
        </label>
        <div class="tie-layer-tools">
          <button type="button" class="tie-layer-tool-btn tie-layer-stitch-btn" tooltip-content="${labels.stitchText}">
            ${layerIcons.stitch}
            <span>${labels.stitchText}</span>
          </button>
          <button type="button" class="tie-layer-tool-btn tie-layer-fit-btn" tooltip-content="${labels.fitCanvasText}">
            ${layerIcons.fitCanvas}
          </button>
        </div>
      </div>

      <div class="tie-layer-stitch-popover" style="display:none;">
        <div class="tie-stitch-actions">
          <button type="button" class="tie-stitch-action-btn" data-stitch="horizontal">${labels.horizontalStitchText}</button>
          <button type="button" class="tie-stitch-action-btn" data-stitch="vertical">${labels.verticalStitchText}</button>
        </div>
        <div class="tie-stitch-options">
          <label class="tie-stitch-opt-check">
            <input type="checkbox" class="tie-stitch-normalize-input" checked />
            <span>${labels.matchSizeText}</span>
          </label>
          <label class="tie-stitch-opt-gap">
            <span>${labels.gapText}</span>
            <input type="number" class="tie-stitch-gap-input" min="0" max="200" value="0" />px
          </label>
        </div>
        <div class="tie-align-row">
          <button type="button" class="tie-align-btn" data-align="left" title="左对齐">左</button>
          <button type="button" class="tie-align-btn" data-align="centerX" title="水平居中">中</button>
          <button type="button" class="tie-align-btn" data-align="right" title="右对齐">右</button>
          <button type="button" class="tie-align-btn" data-align="top" title="顶对齐">顶</button>
          <button type="button" class="tie-align-btn" data-align="centerY" title="垂直居中">垂</button>
          <button type="button" class="tie-align-btn" data-align="bottom" title="底对齐">底</button>
        </div>
      </div>

      <div class="tie-layer-props-wrap">
        <select class="tie-layer-blend-select" title="${labels.blendModeText}">
          <option value="source-over">正常</option>
          <option value="multiply">正片叠底</option>
          <option value="screen">滤色</option>
          <option value="overlay">叠加</option>
          <option value="darken">变暗</option>
          <option value="lighten">变亮</option>
        </select>
        <div class="tie-layer-opacity-wrap">
          <input type="range" class="tie-layer-opacity-range" min="0" max="100" value="100" title="${labels.opacityText}" />
          <span class="tie-layer-opacity-val">100%</span>
        </div>
      </div>

      <div class="tie-layer-list-container">
        <ul class="tie-layer-list"></ul>
      </div>

      <div class="tie-layer-artboard-bar">
        <button type="button" class="tie-layer-artboard-size-btn" title="${labels.canvasText}">
          <span class="tie-layer-artboard-label">${labels.canvasText}</span>
          <span class="tie-layer-artboard-size-text">0 × 0</span>
        </button>
        <div class="tie-layer-artboard-bg-group">
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-transparent active" data-bg="transparent" title="${labels.transparentText}"></button>
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-white" data-bg="#ffffff" title="#ffffff"></button>
          <button type="button" class="tie-artboard-bg-btn tie-artboard-bg-black" data-bg="#000000" title="#000000"></button>
          <input type="color" class="tie-artboard-bg-picker" value="#ffffff" title="${labels.canvasText}" />
        </div>
      </div>

      <div class="tie-layer-artboard-edit" style="display:none;">
        <input type="number" class="tie-artboard-w-input" min="1" value="800" />
        <span>×</span>
        <input type="number" class="tie-artboard-h-input" min="1" value="600" />
        <button type="button" class="tie-artboard-apply-btn">确定</button>
      </div>

      <ul class="tie-layer-context-menu" style="display:none;">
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
