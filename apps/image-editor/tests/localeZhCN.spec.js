import zhCNDefault, { zhCN } from '@/ui/locale/zh_CN';
import Locale from '@/ui/locale/locale';
import { HELP_MENU_TITLE_KEYS } from '@/ui/helpMenu';

describe('zh_CN locale', () => {
  it('exports the same locale map as default and named export', () => {
    expect(zhCNDefault).toBe(zhCN);
    expect(typeof zhCN).toBe('object');
  });

  it('provides Simplified Chinese translations for help menus, palettes, and layer tooltips', () => {
    const locale = new Locale(zhCN);

    Object.values(HELP_MENU_TITLE_KEYS).forEach((key) => {
      const value = zhCN[key];
      expect(typeof value).toBe('string');
      expect(value.length).toBeGreaterThan(0);
    });

    [
      'Toolbar',
      'Layers',
      'Collapse',
      'Expand',
      'Expand Layers',
      'Drag to reorder',
      'Hide',
      'Show',
      'Unlock',
      'Lock',
      'Click to unlock as normal layer',
      'Background cannot be deleted',
      'NextStep',
      'ResetStep',
      'Add Image',
      'Stitch',
      'Fit Canvas',
      'Edit Canvas Size',
      'White',
      'Black',
      'Custom Background',
      'Align Left',
      'Delete Layer',
    ].forEach((key) => {
      expect(typeof zhCN[key]).toBe('string');
      expect(locale.localize(key)).toBe(zhCN[key]);
    });
  });
});
