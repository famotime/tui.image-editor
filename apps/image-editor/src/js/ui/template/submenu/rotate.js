/**
 * @param {Object} submenuInfo - submenu info for make template
 *   @param {Locale} locale - Translate text
 *   @param {Function} makeSvgIcon - svg icon generator
 * @returns {string}
 */
export default ({ locale, makeSvgIcon }) => `
    <ul class="tui-image-editor-submenu-item">
        <li class="tui-image-editor-scope-badge tie-rotate-scope-badge" data-scope="canvas"></li>
        <li class="tie-rotate-button">
            <div class="tui-image-editor-button clockwise" tooltip-content="+30°">
                <div>
                    ${makeSvgIcon(['normal', 'active'], 'rotate-clockwise', true)}
                </div>
                <label> +30° </label>
            </div>
            <div class="tui-image-editor-button counterclockwise" tooltip-content="-30°">
                <div>
                    ${makeSvgIcon(['normal', 'active'], 'rotate-counterclockwise', true)}
                </div>
                <label> -30° </label>
            </div>
            <!-- 新增：旋转重置按钮，恢复初始角度0 -->
            <div class="tui-image-editor-button reset" tooltip-content="${locale.localize(
              'Reset'
            )}">
                <div>
                    ${makeSvgIcon(['normal', 'active'], 'reset', true)}
                </div>
                <label>
                    ${locale.localize('Reset')}
                </label>
            </div>
        </li>
        <li class="tui-image-editor-partition only-left-right">
            <div></div>
        </li>
        <li class="tui-image-editor-newline tui-image-editor-range-wrap">
            <label class="range">${locale.localize('Angle')}</label>
            <div class="tie-rotate-range"></div>
            <input class="tie-rotate-range-value tui-image-editor-range-value" value="0" /> <label>°</label>
        </li>
    </ul>
`;
