import { layerIcons } from '@/ui/icons/layerIcons';

/* eslint-disable prettier/prettier */
export default ({
    commonStyle,
    locale,
    layerEnabled = true,
}) => {
    const toolbarTitle = (locale && locale.localize('Toolbar')) || '工具';
    const layerTitle = (locale && locale.localize('Layers')) || '图层';
    const collapseText = (locale && locale.localize('Collapse')) || '折叠';
    const rightPaletteHtml = layerEnabled
        ? `
            <div class="tui-image-editor-controls tui-image-editor-right-palette right-palette">
                <div class="tui-image-editor-palette-header">
                    <span class="tui-image-editor-palette-title">${layerTitle}</span>
                    <button type="button" class="tui-image-editor-palette-toggle-btn tie-layer-toggle-btn" tooltip-content="${collapseText}">${layerIcons.chevronUp}</button>
                </div>
                <div class="tui-image-editor-layer-body">
                </div>
            </div>
        `
        : '';

    return `
    <div class="tui-image-editor-main-container" style="${commonStyle}">
        <div class="tui-image-editor-workspace">
            <div class="tui-image-editor-controls tui-image-editor-left-palette left-palette">
                <div class="tui-image-editor-palette-header">
                    <span class="tui-image-editor-palette-title">${toolbarTitle}</span>
                    <button type="button" class="tui-image-editor-palette-toggle-btn tie-toolbar-toggle-btn" tooltip-content="${collapseText}">${layerIcons.chevronUp}</button>
                </div>
                <div class="tui-image-editor-palette-body">
                    <ul class="tui-image-editor-menu"></ul>
                </div>
            </div>
            <div class="tui-image-editor-main">
                <div class="tui-image-editor-wrap">
                    <div class="tui-image-editor-size-wrap">
                        <div class="tui-image-editor-align-wrap">
                            <div class="tui-image-editor"></div>
                        </div>
                    </div>
                </div>
            </div>
            ${rightPaletteHtml}
        </div>
    </div>
`;
};
