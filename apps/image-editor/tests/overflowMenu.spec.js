import OverflowMenu from '@/ui/overflowMenu';

describe('OverflowMenu', () => {
  let root, helpBar, subMenuEl, buttonElements, actions, overflowMenu;

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML = `
      <div class="header-wrap">
        <ul class="tui-image-editor-help-menu">
          <li class="tie-btn-undo tui-image-editor-item help enabled" tooltip-content="Undo"><svg></svg></li>
          <li class="tie-help-partition"></li>
          <li class="tie-btn-download tui-image-editor-item help enabled" tooltip-content="Download"><svg></svg></li>
        </ul>
      </div>
      <div class="tui-image-editor-main">
        <div class="tui-image-editor-submenu">
          <div class="tui-image-editor-menu-draw">
            <div class="tui-image-editor-button free"><label>Free</label></div>
            <div class="tui-image-editor-button line"><label>Line</label></div>
          </div>
        </div>
        <div class="tui-image-editor-options-info"></div>
      </div>
    `;
    helpBar = root.querySelector('.tui-image-editor-help-menu');
    subMenuEl = root.querySelector('.tui-image-editor-submenu');
    buttonElements = {
      undo: root.querySelector('.tie-btn-undo'),
      download: root.querySelectorAll('.tie-btn-download'),
    };
    actions = {
      main: {
        download: jest.fn(),
      },
    };

    overflowMenu = new OverflowMenu({
      locale: { localize: (key) => key },
      actions,
      getSubmenu: () => 'draw',
      onToggleHistory: jest.fn(),
    });
    overflowMenu.createHelpMoreElement(helpBar);
    overflowMenu.init({
      helpMenuBarElement: helpBar,
      subMenuElement: subMenuEl,
      selectedElement: root,
      buttonElements,
    });
  });

  afterEach(() => {
    if (overflowMenu) {
      overflowMenu.destroy();
    }
  });

  it('collapses overflowing help items and triggers download action from dropdown', () => {
    Object.defineProperty(helpBar.parentElement, 'offsetWidth', { value: 60, configurable: true });
    overflowMenu.updateToolbarOverflow();

    expect(overflowMenu.moreMenuElement.style.display).toBe('inline-flex');
    const downloadDropItem = overflowMenu.moreDropdownList.querySelector(
      '[data-menu-name="download"]'
    );
    expect(downloadDropItem).not.toBeNull();

    downloadDropItem.click();
    expect(actions.main.download).toHaveBeenCalled();
  });

  it('syncs dropdown status and resets submenu more panel cleanly', () => {
    Object.defineProperty(helpBar.parentElement, 'offsetWidth', { value: 40, configurable: true });
    overflowMenu.updateToolbarOverflow();

    buttonElements.undo.classList.remove('enabled');
    overflowMenu.syncDropdownItemStatus('undo');

    const undoDropItem = overflowMenu.moreDropdownList.querySelector('[data-menu-name="undo"]');
    expect(undoDropItem.classList.contains('disabled')).toBe(true);

    overflowMenu.submenuMoreElement.style.display = 'inline-flex';
    overflowMenu.submenuMoreElement.classList.add('opened');
    overflowMenu.resetSubmenuMore();

    expect(overflowMenu.submenuMoreElement.style.display).toBe('none');
    expect(overflowMenu.submenuMoreElement.classList.contains('opened')).toBe(false);
  });
});
