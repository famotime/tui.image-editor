import fs from 'fs';
import path from 'path';
import UI from '@/ui';
import Lasso from '@/ui/lasso';
import { HELP_MENUS } from '@/consts';
import { FEATURE_FLAGS } from '@/featureFlags/featureFlags';

describe('UI', () => {
  let ui, options, originalMenus, originalHelpMenus, originalPanels;

  beforeEach(() => {
    originalMenus = { ...FEATURE_FLAGS.menus };
    originalHelpMenus = { ...FEATURE_FLAGS.helpMenus };
    originalPanels = { ...FEATURE_FLAGS.panels };
    Object.keys(FEATURE_FLAGS.menus).forEach((key) => {
      FEATURE_FLAGS.menus[key] = true;
    });
    Object.keys(FEATURE_FLAGS.helpMenus).forEach((key) => {
      FEATURE_FLAGS.helpMenus[key] = true;
    });
    Object.keys(FEATURE_FLAGS.panels).forEach((key) => {
      FEATURE_FLAGS.panels[key] = true;
    });

    options = {
      loadImage: { path: 'mockImagePath', name: '' },
      menu: ['resize', 'crop', 'flip', 'rotate', 'draw', 'shape', 'icon', 'text', 'mask', 'filter'],
      initMenu: 'shape',
      menuBarPosition: 'bottom',
    };
    ui = new UI(document.createElement('div'), options, {});
  });

  afterEach(() => {
    Object.assign(FEATURE_FLAGS.menus, originalMenus);
    Object.assign(FEATURE_FLAGS.helpMenus, originalHelpMenus);
    Object.assign(FEATURE_FLAGS.panels, originalPanels);
  });

  describe('Destroy()', () => {
    it('should be executed for all menu instances', () => {
      const spies = [];
      options.menu.forEach((menu) => {
        spies.push(jest.spyOn(ui[menu], 'destroy'));
      });

      ui._destroyAllMenu();

      spies.forEach((spy) => {
        expect(spy).toHaveBeenCalled();
      });
    });

    it('should execute "removeEventListener" for all menus', () => {
      const allUiButtonElementName = [...options.menu, ...HELP_MENUS];
      allUiButtonElementName.forEach((element) => {
        jest.spyOn(ui._buttonElements[element], 'removeEventListener');
      });

      ui._removeUiEvent();

      allUiButtonElementName.forEach((element) => {
        expect(ui._buttonElements[element].removeEventListener).toHaveBeenCalled();
      });
    });
  });

  describe('_changeMenu()', () => {
    it('should execute when the menu changes', () => {
      ui.submenu = 'shape';
      jest.spyOn(ui, 'resizeEditor');
      ui.shape.changeStandbyMode = jest.fn();
      jest.spyOn(ui.filter, 'changeStartMode');
      ui._actions.main = { changeSelectableAll: jest.fn() };
      ui.resizeEditor = jest.fn();

      ui._changeMenu('filter', false, false);

      expect(ui.shape.changeStandbyMode).toHaveBeenCalled();
      expect(ui.filter.changeStartMode).toHaveBeenCalled();
    });
  });

  describe('_makeSubMenu()', () => {
    it('should execute for the number of menus specified in the option.', () => {
      const makeMenuElementSpy = jest.spyOn(ui, '_makeMenuElement');

      ui._makeSubMenu();

      expect(makeMenuElementSpy).toHaveBeenCalledTimes(options.menu.length);
    });

    it('should create instance of the menu specified in the option', () => {
      jest.spyOn(ui, '_makeMenuElement');
      const getConstructorName = (constructor) => constructor.toString().match(/^class (.+?) /)[1];

      ui._makeSubMenu();

      options.menu.forEach((menu) => {
        const constructorNameOfInstance = getConstructorName(ui[menu].constructor);
        const expected = menu.replace(/^[a-z]/, ($0) => $0.toUpperCase());

        expect(constructorNameOfInstance).toBe(expected);
      });
    });
  });

  describe('initCanvas()', () => {
    beforeEach(() => {
      ui._editorElement = {
        querySelector: jest.fn(() => document.createElement('div')),
      };
      ui._actions.main = {
        initLoadImage: jest.fn(() => Promise.resolve()),
      };
    });

    it('should be run as required when initCanvas is executed', async () => {
      ui.activeMenuEvent = jest.fn();
      const addLoadEventSpy = jest.spyOn(ui, '_addLoadEvent');

      await ui.initCanvas();

      expect(addLoadEventSpy).toHaveBeenCalled();
    });

    it('should not be run when has not image path', () => {
      jest.spyOn(ui, '_getLoadImage').mockReturnValue({ path: '' });

      ui.initCanvas();

      expect(ui._actions.main.initLoadImage).not.toHaveBeenCalled();
    });

    it('should be executed even if there is no image path', () => {
      jest.spyOn(ui, '_getLoadImage').mockReturnValue({ path: '' });
      jest.spyOn(ui, '_addLoadEvent');

      ui.initCanvas();

      expect(ui._addLoadEvent).toHaveBeenCalled();
    });
  });

  describe('Toolbar Overflow & More Menu', () => {
    it('should create more menu element and dropdown panel in help menu bar', () => {
      expect(ui._moreMenuElement).toBeDefined();
      expect(ui._moreDropdownPanel).toBeDefined();
      expect(ui._moreDropdownList).toBeDefined();
      expect(ui._helpMenuBarElement.contains(ui._moreMenuElement)).toBe(true);
    });

    it('should show all items and hide more menu when container width is sufficient', () => {
      const parent = ui._helpMenuBarElement.parentElement;
      Object.defineProperty(parent, 'offsetWidth', { value: 1200, configurable: true });

      ui._updateToolbarOverflow();

      expect(ui._moreMenuElement.style.display).toBe('none');
      const hiddenItems = ui._helpMenuBarElement.querySelectorAll('.tie-overflow-hidden');
      expect(hiddenItems.length).toBe(0);
    });

    it('should collapse overflow items and display more menu when container width is narrow', () => {
      const parent = ui._helpMenuBarElement.parentElement;
      Object.defineProperty(parent, 'offsetWidth', { value: 200, configurable: true });

      ui._updateToolbarOverflow();

      expect(ui._moreMenuElement.style.display).toBe('inline-flex');
      const hiddenItems = ui._helpMenuBarElement.querySelectorAll('.tie-overflow-hidden');
      expect(hiddenItems.length).toBeGreaterThan(0);

      const dropdownItems = ui._moreDropdownList.querySelectorAll('.tie-more-dropdown-item');
      expect(dropdownItems.length).toBeGreaterThan(0);
    });

    it('should toggle opened class when more button is clicked and close on document click', () => {
      expect(ui._moreMenuElement.classList.contains('opened')).toBe(false);

      ui._moreMenuElement.click();
      expect(ui._moreMenuElement.classList.contains('opened')).toBe(true);

      document.body.click();
      expect(ui._moreMenuElement.classList.contains('opened')).toBe(false);
    });

    it('should proxy click event to original button when enabled dropdown item is clicked', () => {
      // 启用 redo 按钮
      ui.changeHelpButtonEnabled('redo', true);

      const parent = ui._helpMenuBarElement.parentElement;
      Object.defineProperty(parent, 'offsetWidth', { value: 200, configurable: true });
      ui._updateToolbarOverflow();

      const redoItem = ui._moreDropdownList.querySelector('[data-menu-name="redo"]');
      expect(redoItem).not.toBeNull();
      expect(redoItem.classList.contains('disabled')).toBe(false);

      const origBtn = ui._buttonElements.redo;
      const clickSpy = jest.fn();
      origBtn.addEventListener('click', clickSpy);

      ui._moreMenuElement.classList.add('opened');
      redoItem.click();

      expect(ui._moreMenuElement.classList.contains('opened')).toBe(false);
      expect(clickSpy).toHaveBeenCalled();
    });

    it('should not proxy click when disabled dropdown item is clicked', () => {
      ui.changeHelpButtonEnabled('delete', false);

      const parent = ui._helpMenuBarElement.parentElement;
      Object.defineProperty(parent, 'offsetWidth', { value: 200, configurable: true });
      ui._updateToolbarOverflow();

      const deleteItem = ui._moreDropdownList.querySelector('[data-menu-name="delete"]');
      expect(deleteItem).not.toBeNull();
      expect(deleteItem.classList.contains('disabled')).toBe(true);

      const origBtn = ui._buttonElements.delete;
      const clickSpy = jest.fn();
      origBtn.addEventListener('click', clickSpy);

      ui._moreMenuElement.classList.add('opened');
      deleteItem.click();

      expect(clickSpy).not.toHaveBeenCalled();
    });
  });

  describe('Submenu Overflow More Menu', () => {
    it('should create tie-submenu-more-wrap element with dark button and dropdown panel', () => {
      expect(ui._submenuMoreElement).toBeDefined();
      expect(ui._submenuMoreElement.classList.contains('tie-submenu-more-wrap')).toBe(true);
      expect(ui._submenuMoreElement.querySelector('.tie-submenu-more-btn')).not.toBeNull();
      expect(ui._submenuMoreElement.querySelector('.tie-submenu-more-panel')).not.toBeNull();
      expect(ui._submenuMoreElement.querySelector('.tie-submenu-more-content')).not.toBeNull();
    });

    it('should hide submenu more button when no items overflow', () => {
      ui.submenu = 'filter';
      ui._updateSubmenuOverflow();

      expect(ui._submenuMoreElement.style.display).toBe('none');
      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(false);
    });

    it('should show more button, populate dropdown, and toggle opened state on overflow', () => {
      ui.submenu = 'filter';
      const filterMenuEl = ui._subMenuElement.querySelector('.tui-image-editor-menu-filter');

      // 模拟子菜单容器宽度与项的坐标
      ui._subMenuElement.getBoundingClientRect = jest.fn(() => ({
        left: 0,
        right: 300,
        width: 300,
      }));

      const chips = filterMenuEl.querySelectorAll('.tie-filter-group-presets .tui-filter-chip');
      chips.forEach((chip, index) => {
        // 模拟可见性 offsetParent
        Object.defineProperty(chip, 'offsetParent', { value: filterMenuEl, configurable: true });
        Object.defineProperty(chip, 'offsetWidth', { value: 60, configurable: true });
        chip.getBoundingClientRect = jest.fn(() => ({
          left: index * 60,
          right: (index + 1) * 60,
          width: 60,
        }));
      });

      ui._updateSubmenuOverflow();

      // 容器 right 为 300，rightBoundary 为 272，第 5 个及以后 (right >= 300) 会被判定为溢出
      expect(ui._submenuMoreElement.style.display).toBe('inline-flex');
      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(false);

      const items = ui._submenuMoreContent.querySelectorAll('.tie-submenu-more-item');
      expect(items.length).toBeGreaterThan(0);

      // 点击展开
      ui._submenuMoreElement.click();
      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(true);

      // 点击页面外部收起
      document.body.click();
      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(false);
    });

    it('should proxy click to original filter item and close dropdown when item clicked', () => {
      ui.submenu = 'filter';
      const filterMenuEl = ui._subMenuElement.querySelector('.tui-image-editor-menu-filter');

      ui._subMenuElement.getBoundingClientRect = jest.fn(() => ({
        left: 0,
        right: 100,
        width: 100,
      }));

      const chips = filterMenuEl.querySelectorAll('.tie-filter-group-presets .tui-filter-chip');
      chips.forEach((chip, index) => {
        Object.defineProperty(chip, 'offsetParent', { value: filterMenuEl, configurable: true });
        Object.defineProperty(chip, 'offsetWidth', { value: 60, configurable: true });
        chip.getBoundingClientRect = jest.fn(() => ({
          left: index * 60,
          right: (index + 1) * 60,
          width: 60,
        }));
      });

      ui._updateSubmenuOverflow();

      const firstMoreItem = ui._submenuMoreContent.querySelector('.tie-submenu-more-item');
      expect(firstMoreItem).not.toBeNull();

      ui._submenuMoreElement.classList.add('opened');

      const targetInput = chips[1].querySelector('input');
      const clickSpy = jest.fn();
      targetInput.addEventListener('click', clickSpy);

      firstMoreItem.click();

      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(false);
      expect(clickSpy).toHaveBeenCalled();
    });

    it('should reset submenu more element when submenu is deactivated', () => {
      ui.submenu = 'filter';
      ui._submenuMoreElement.style.display = 'inline-flex';
      ui._submenuMoreElement.classList.add('opened');

      ui._deactivateSubmenu(false);

      expect(ui._submenuMoreElement.classList.contains('opened')).toBe(false);
      expect(ui._submenuMoreElement.style.display).toBe('none');
    });
  });

  describe('Floating Palettes Management', () => {
    it('should toggle left and right palette collapsed state and persist it', () => {
      const saveToolbarCollapsedSpy = jest.spyOn(ui._persistenceManager, 'saveToolbarCollapsed');
      const saveLayerCollapsedSpy = jest.spyOn(ui._persistenceManager, 'saveLayerCollapsed');
      ui.resizeEditor = jest.fn();

      const leftToggleBtn = ui._selectedElement.querySelector(
        '.tui-image-editor-left-palette .tui-image-editor-palette-toggle-btn'
      );
      leftToggleBtn.click();

      expect(ui._selectedElement.classList.contains('palette-collapsed')).toBe(true);
      expect(saveToolbarCollapsedSpy).toHaveBeenCalledWith(true);

      const rightPalette = ui._selectedElement.querySelector('.tui-image-editor-right-palette');
      const rightToggleBtn = rightPalette.querySelector('.tui-image-editor-palette-toggle-btn');
      rightToggleBtn.click();
      expect(rightPalette.classList.contains('palette-collapsed')).toBe(true);
      expect(saveLayerCollapsedSpy).toHaveBeenCalledWith(true);
    });

    it('should drag left palette within workspace bounds and persist position', () => {
      const saveToolbarPositionSpy = jest.spyOn(ui._persistenceManager, 'saveToolbarPosition');
      const leftPalette = ui._selectedElement.querySelector('.tui-image-editor-left-palette');
      const header = leftPalette.querySelector('.tui-image-editor-palette-header');

      Object.defineProperty(ui._selectedElement, 'clientWidth', { value: 800, configurable: true });
      Object.defineProperty(ui._selectedElement, 'clientHeight', {
        value: 600,
        configurable: true,
      });
      Object.defineProperty(leftPalette, 'offsetWidth', { value: 100, configurable: true });
      Object.defineProperty(leftPalette, 'offsetHeight', { value: 200, configurable: true });

      header.dispatchEvent(
        new MouseEvent('mousedown', { clientX: 10, clientY: 10, bubbles: true })
      );
      document.dispatchEvent(
        new MouseEvent('mousemove', { clientX: 60, clientY: 50, bubbles: true })
      );
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

      expect(leftPalette.style.left).toBe('50px');
      expect(leftPalette.style.top).toBe('40px');
      expect(saveToolbarPositionSpy).toHaveBeenCalled();
    });

    it('should clamp left and right palettes within workspace bounds', () => {
      const workspace =
        ui._selectedElement.querySelector('.tui-image-editor-workspace') || ui._selectedElement;
      const leftPalette = ui._selectedElement.querySelector('.tui-image-editor-left-palette');

      Object.defineProperty(workspace, 'clientWidth', { value: 500, configurable: true });
      Object.defineProperty(workspace, 'clientHeight', { value: 400, configurable: true });
      Object.defineProperty(leftPalette, 'offsetWidth', { value: 100, configurable: true });
      Object.defineProperty(leftPalette, 'offsetHeight', { value: 120, configurable: true });

      leftPalette.style.left = '480px';
      leftPalette.style.top = '350px';

      ui._clampPalettes();

      expect(leftPalette.style.left).toBe('400px');
      expect(leftPalette.style.top).toBe('280px');
    });

    it('should clean up palette and overflow listeners on destroy', () => {
      const target = ui._selectedElement;
      const paletteDestroySpy = jest.spyOn(ui._paletteManager, 'destroy');
      const overflowDestroySpy = jest.spyOn(ui._overflowMenu, 'destroy');

      ui.destroy();

      expect(target.innerHTML).toBe('');
      expect(paletteDestroySpy).toHaveBeenCalled();
      expect(overflowDestroySpy).toHaveBeenCalled();
      expect(ui._paletteManager).toBeNull();
      expect(ui._overflowMenu).toBeNull();
      expect(ui._moreMenuElement).toBeNull();
    });
  });

  describe('Help Menu Icon Normalization', () => {
    it('should render addImage button via theme SVG sprite with #ic-add-image', () => {
      const addImageBtn = ui._helpMenuBarElement.querySelector('.tie-btn-addImage');
      const svg = addImageBtn.querySelector('svg.svg_ic-menu');
      const uses = addImageBtn.querySelectorAll('svg.svg_ic-menu > use');

      expect(addImageBtn.classList.contains('enabled')).toBe(true);
      expect(svg).not.toBeNull();
      expect(uses.length).toBe(3);
      expect(uses[0].getAttribute('xlink:href')).toBe('#ic-add-image');
      expect(uses[0].getAttribute('class')).toContain('normal use-default');
      expect(uses[1].getAttribute('class')).toContain('disabled use-default');
      expect(uses[2].getAttribute('class')).toContain('hover use-default');
    });

    it('should define #ic-add-image and unified Lucide wireframe symbols in default.svg', async () => {
      const svgPath = path.resolve(__dirname, '../src/svg/default.svg');
      const svgContent = await fs.promises.readFile(svgPath, 'utf8');
      const doc = new DOMParser().parseFromString(svgContent, 'text/xml');

      expect(doc.querySelector('parsererror')).toBeNull();

      const expectedWireframeIds = [
        'ic-zoom-in',
        'ic-zoom-out',
        'ic-hand',
        'ic-undo',
        'ic-redo',
        'ic-history',
        'ic-reset',
        'ic-delete',
        'ic-delete-all',
        'ic-view-original',
        'ic-load',
        'ic-add-image',
        'ic-download',
        'ic-draw',
        'ic-flip',
        'ic-rotate',
        'ic-lasso',
        'ic-shape',
        'ic-icon',
        'ic-text',
        'ic-mask',
        'ic-filter',
        'ic-mosaic',
        'ic-annotation',
      ];

      expectedWireframeIds.forEach((id) => {
        const symbol = doc.getElementById(id);
        expect(symbol).not.toBeNull();
        expect(symbol.getAttribute('viewBox')).toBe('0 0 24 24');
        const shapes = symbol.querySelectorAll('path, circle, rect, line, polyline, polygon');
        expect(shapes.length).toBeGreaterThan(0);
        shapes.forEach((shape) => {
          expect(shape.getAttribute('fill')).toBe('none');
          expect(shape.getAttribute('stroke')).toBe('inherit');
          expect(shape.getAttribute('stroke-width')).toBe('1.75');
        });
      });
    });

    it('should render overflow more buttons with Lucide wireframe stroke icons', () => {
      const helpMoreSvg = ui._moreMenuElement.querySelector('svg');
      const submenuMoreSvg = ui._submenuMoreElement.querySelector('.tie-submenu-more-btn svg');

      expect(helpMoreSvg.getAttribute('fill')).toBe('none');
      expect(helpMoreSvg.getAttribute('stroke')).toBe('currentColor');
      expect(helpMoreSvg.getAttribute('stroke-width')).toBe('1.75');

      expect(submenuMoreSvg.getAttribute('fill')).toBe('none');
      expect(submenuMoreSvg.getAttribute('stroke')).toBe('currentColor');
      expect(submenuMoreSvg.getAttribute('stroke-width')).toBe('1.75');
    });

    it('should set empty title on file inputs to prevent native double tooltips', () => {
      const loadInput = ui._helpMenuBarElement.querySelector('input.tui-image-editor-load-btn');
      const addImageInput = ui._helpMenuBarElement.querySelector(
        'input.tui-image-editor-add-image-btn'
      );

      expect(loadInput.getAttribute('title')).toBe('');
      expect(addImageInput.getAttribute('title')).toBe('');
    });
  });
});

describe('Lasso UI', () => {
  let lasso, actions, subMenuElement;

  beforeEach(() => {
    subMenuElement = document.createElement('div');
    actions = {
      setLassoMode: jest.fn(),
      getLassoMode: jest.fn(() => null),
      stopDrawingMode: jest.fn(),
      discardSelection: jest.fn(),
    };
    lasso = new Lasso(subMenuElement, {
      locale: { localize: (message) => message },
      makeSvgIcon: () => '',
      menuBarPosition: 'bottom',
      usageStatistics: false,
    });
    lasso.addEvent(actions);
  });

  afterEach(() => {
    lasso.destroy();
  });

  it('should keep freehand selected after standby and start until the user changes it', () => {
    const freehandButton = subMenuElement.querySelector('.freehand .tui-image-editor-button');

    freehandButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    lasso.changeStandbyMode();
    lasso.changeStartMode();

    expect(lasso.type).toBe('freehand');
    expect(freehandButton.classList.contains('active')).toBe(true);
    expect(actions.setLassoMode).toHaveBeenLastCalledWith('freehand');
  });
});
