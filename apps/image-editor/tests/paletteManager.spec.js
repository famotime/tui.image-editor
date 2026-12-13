import PaletteManager from '@/ui/paletteManager';

describe('PaletteManager', () => {
  let rootElement, leftPalette, rightPalette, persistence, onResize, manager;

  beforeEach(() => {
    rootElement = document.createElement('div');
    rootElement.className = 'tui-image-editor-container';
    rootElement.innerHTML = `
      <div class="tui-image-editor-workspace">
        <div class="tui-image-editor-left-palette">
          <div class="tui-image-editor-palette-header">
            <button type="button" class="tui-image-editor-palette-toggle-btn"></button>
          </div>
        </div>
        <div class="tui-image-editor-right-palette">
          <div class="tui-image-editor-palette-header">
            <button type="button" class="tui-image-editor-palette-toggle-btn"></button>
          </div>
        </div>
      </div>
    `;
    leftPalette = rootElement.querySelector('.tui-image-editor-left-palette');
    rightPalette = rootElement.querySelector('.tui-image-editor-right-palette');

    persistence = {
      getToolbarState: jest.fn(() => null),
      saveToolbarCollapsed: jest.fn(),
      saveToolbarPosition: jest.fn(),
      getLayerState: jest.fn(() => null),
      saveLayerCollapsed: jest.fn(),
      saveLayerPosition: jest.fn(),
    };
    onResize = jest.fn();

    manager = new PaletteManager({
      rootElement,
      locale: { localize: (key) => key },
      persistenceManager: persistence,
      onResize,
    });
  });

  afterEach(() => {
    if (manager) {
      manager.destroy();
    }
  });

  it('restores saved left and right palette positions and collapsed states', () => {
    persistence.getToolbarState.mockReturnValue({
      position: { left: 40, top: 80 },
      collapsed: true,
    });
    persistence.getLayerState.mockReturnValue({
      position: { left: 320, top: 110 },
      collapsed: true,
    });

    manager.restore();

    expect(leftPalette.style.left).toBe('40px');
    expect(leftPalette.style.top).toBe('80px');
    expect(rootElement.classList.contains('palette-collapsed')).toBe(true);

    expect(rightPalette.style.left).toBe('320px');
    expect(rightPalette.style.top).toBe('110px');
    expect(rightPalette.classList.contains('palette-collapsed')).toBe(true);
  });

  it('toggles left and right palettes and notifies onResize and persistence', () => {
    manager.attach({ layerEnabled: true });

    leftPalette.querySelector('.tui-image-editor-palette-toggle-btn').click();
    expect(rootElement.classList.contains('palette-collapsed')).toBe(true);
    expect(persistence.saveToolbarCollapsed).toHaveBeenCalledWith(true);

    rightPalette.querySelector('.tui-image-editor-palette-toggle-btn').click();
    expect(rightPalette.classList.contains('palette-collapsed')).toBe(true);
    expect(persistence.saveLayerCollapsed).toHaveBeenCalledWith(true);
    expect(onResize).toHaveBeenCalledTimes(2);
  });

  it('drags right palette within workspace and clamps overflow coordinates', () => {
    const workspace = rootElement.querySelector('.tui-image-editor-workspace');
    Object.defineProperty(workspace, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(workspace, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(rightPalette, 'offsetWidth', { value: 120, configurable: true });
    Object.defineProperty(rightPalette, 'offsetHeight', { value: 150, configurable: true });

    manager.attach({ layerEnabled: true });
    const header = rightPalette.querySelector('.tui-image-editor-palette-header');

    header.dispatchEvent(new MouseEvent('mousedown', { clientX: 0, clientY: 0, bubbles: true }));
    document.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 900, clientY: 900, bubbles: true })
    );
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    expect(rightPalette.style.left).toBe('480px');
    expect(rightPalette.style.top).toBe('250px');
    expect(persistence.saveLayerPosition).toHaveBeenCalled();
  });
});
