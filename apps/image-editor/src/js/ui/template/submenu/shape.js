/* eslint-disable prettier/prettier */
/**
 * @param {Object} submenuInfo - submenu info for make template
 *   @param {Locale} locale - Translate text
 *   @param {Function} makeSvgIcon - svg icon generator
 * @returns {string}
 */
export default ({ locale }) => `
    <ul class="tui-image-editor-submenu-item">
        <!-- 形状类型分段控制器：矩形 / 圆形 / 三角形 -->
        <li class="tie-shape-button tui-segmented-control">
            <div class="tui-image-editor-button rect" tooltip-content="${locale.localize('Rectangle')}">
                <div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="4.5" y="4.5" width="15" height="15" rx="2" />
                    </svg>
                </div>
            </div>
            <div class="tui-image-editor-button circle" tooltip-content="${locale.localize('Circle')}">
                <div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                        <circle cx="12" cy="12" r="8" />
                    </svg>
                </div>
            </div>
            <div class="tui-image-editor-button triangle" tooltip-content="${locale.localize('Triangle')}">
                <div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                        <polygon points="12 4.5 4.5 18.5 19.5 18.5" />
                    </svg>
                </div>
            </div>
        </li>
        <li class="tui-image-editor-partition">
            <div></div>
        </li>
        <!-- 填充色与描边色 -->
        <li class="tie-shape-color-button">
            <div class="tie-color-fill" data-label="${locale.localize('Fill')}" tooltip-content="${locale.localize('Fill')}"></div>
            <div class="tie-color-stroke" data-label="${locale.localize('Stroke')}" tooltip-content="${locale.localize('Stroke')}"></div>
        </li>
        <li class="tui-image-editor-partition">
            <div></div>
        </li>
        <!-- 描边粗细 -->
        <li class="tui-image-editor-newline tui-image-editor-range-wrap" tooltip-content="${locale.localize('Stroke')} (px)">
            <label class="range">${locale.localize('Stroke')}</label>
            <div class="tie-stroke-range"></div>
            <input class="tie-stroke-range-value tui-image-editor-range-value" value="0" />
        </li>
    </ul>
`;
