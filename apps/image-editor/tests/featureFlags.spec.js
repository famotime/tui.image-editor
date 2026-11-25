import {
  DEFAULT_MENUS,
  FEATURE_FLAGS,
  getEnabledMenus,
  isHelpMenuDisabled,
  isHelpMenuEnabled,
  isMenuDisabled,
  isMenuEnabled,
  isPanelDisabled,
  isPanelEnabled,
} from '@/featureFlags/featureFlags';
import Ui from '@/ui';

describe('featureFlags', () => {
  it('enables all default menus, helpMenus and panels by default', () => {
    DEFAULT_MENUS.forEach((menuName) => {
      expect(FEATURE_FLAGS.menus[menuName]).toBe(true);
      expect(isMenuEnabled(menuName)).toBe(true);
      expect(isMenuDisabled(menuName)).toBe(false);
    });

    Object.keys(FEATURE_FLAGS.helpMenus).forEach((helpMenuName) => {
      expect(FEATURE_FLAGS.helpMenus[helpMenuName]).toBe(true);
      expect(isHelpMenuEnabled(helpMenuName)).toBe(true);
      expect(isHelpMenuDisabled(helpMenuName)).toBe(false);
    });

    expect(isPanelEnabled('layer')).toBe(true);
    expect(isPanelDisabled('layer')).toBe(false);
    expect(getEnabledMenus()).toEqual(DEFAULT_MENUS);
  });

  it('treats only explicit false as disabled', () => {
    const customFlags = {
      menus: { crop: false, filter: false },
      helpMenus: { download: false, history: false },
      panels: { layer: false },
    };

    expect(isMenuEnabled('crop', customFlags)).toBe(false);
    expect(isMenuDisabled('crop', customFlags)).toBe(true);
    expect(isMenuEnabled('flip', customFlags)).toBe(true);

    expect(isHelpMenuEnabled('download', customFlags)).toBe(false);
    expect(isHelpMenuDisabled('download', customFlags)).toBe(true);
    expect(isHelpMenuEnabled('undo', customFlags)).toBe(true);

    expect(isPanelEnabled('layer', customFlags)).toBe(false);
    expect(isPanelDisabled('layer', customFlags)).toBe(true);

    expect(getEnabledMenus(['crop', 'flip', 'filter', 'rotate'], customFlags)).toEqual([
      'flip',
      'rotate',
    ]);
  });
});

describe('Ui feature flag gating', () => {
  let container;
  let originalMenus;
  let originalHelpMenus;
  let originalPanels;

  beforeEach(() => {
    originalMenus = { ...FEATURE_FLAGS.menus };
    originalHelpMenus = { ...FEATURE_FLAGS.helpMenus };
    originalPanels = { ...FEATURE_FLAGS.panels };
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    Object.assign(FEATURE_FLAGS.menus, originalMenus);
    Object.assign(FEATURE_FLAGS.helpMenus, originalHelpMenus);
    Object.assign(FEATURE_FLAGS.panels, originalPanels);
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it('hides disabled menus, helpMenus and layer panel in DOM even when requested via includeUI', () => {
    FEATURE_FLAGS.menus.crop = false;
    FEATURE_FLAGS.menus.filter = false;
    FEATURE_FLAGS.helpMenus.history = false;
    FEATURE_FLAGS.helpMenus.download = false;
    FEATURE_FLAGS.helpMenus.zoomIn = false;
    FEATURE_FLAGS.panels.layer = false;

    const actions = {
      main: {
        adjustCanvasDimension: jest.fn(),
        initLoadImage: jest.fn(() => Promise.resolve()),
      },
      layer: {
        getLayers: jest.fn(() => []),
      },
      history: {},
    };

    const ui = new Ui(
      container,
      {
        menu: ['crop', 'flip', 'filter'],
        initMenu: 'crop',
        persistence: false,
      },
      actions
    );

    expect(ui.options.menu).toEqual(['flip']);
    expect(ui.options.initMenu).toBe('');
    expect(container.querySelector('.tie-btn-crop')).toBeNull();
    expect(container.querySelector('.tie-btn-filter')).toBeNull();
    expect(container.querySelector('.tie-btn-flip')).not.toBeNull();

    expect(container.querySelector('.tie-btn-history')).toBeNull();
    expect(container.querySelector('.tie-btn-download')).toBeNull();
    expect(container.querySelector('.tie-btn-zoomIn')).toBeNull();

    expect(container.querySelector('.tui-image-editor-right-palette')).toBeNull();
    expect(ui.layer).toBeUndefined();

    expect(() => ui.toggleZoomButtonStatus('zoomIn')).not.toThrow();
    expect(() => ui.offZoomInButtonStatus()).not.toThrow();
    expect(() => ui.changeHelpButtonEnabled('download', true)).not.toThrow();
    expect(() => ui.initHistory()).not.toThrow();
    expect(() => ui.clearHistory()).not.toThrow();
    expect(() => ui.activeMenuEvent()).not.toThrow();

    ui.destroy();
  });
});
