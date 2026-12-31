import Locale from '@/ui/locale/locale';
import zhCN from '@/ui/locale/zh_CN';
import controlsTemplate from '@/ui/template/controls';
import rotateTemplate from '@/ui/template/submenu/rotate';
import filterTemplate from '@/ui/template/submenu/filter';
import compressTemplate from '@/ui/template/submenu/compress';
import CompressUi from '@/ui/compress';
import { defaultDrawRangeValues, defaultMosaicSizeRangeValues } from '@/consts';

describe('UX Phase 3 (P2): 自我说明、文案本地化与细节打磨', () => {
  test('Locale 默认参数安全且支持 hasOwnProperty 查找，zh_CN 修正通用名称与滤镜翻译', () => {
    const emptyLocale = new Locale();
    expect(emptyLocale.localize('Crop')).toBe('Crop');

    const zh = new Locale(zhCN);
    expect(zh.localize('Image Editor')).toBe('图片编辑器');
    expect(zh.localize('Distance')).toBe('容差');
    expect(zh.localize('Vintage')).toBe('复古');
    expect(zh.localize('Artboard')).toBe('画板');
    expect(zh.localize('Merge')).toBe('合并');
  });

  test('controls 默认品牌兜底为通用 Image Editor 而非下游业务名', () => {
    const html = controlsTemplate({ menuBarPosition: 'top', locale: new Locale({}) });
    expect(html).toContain('Image Editor');
    expect(html).not.toContain('资源管家');
  });

  test('Rotate 与 Filter 模板展示清晰单位与正确翻译键，Compress 模板移除写死暗色内联样式', () => {
    const zh = new Locale(zhCN);
    const makeSvgIcon = () => '<svg></svg>';

    const rotHtml = rotateTemplate({ locale: zh, makeSvgIcon });
    expect(rotHtml).toContain('+30°');
    expect(rotHtml).toContain('-30°');
    expect(rotHtml).toContain('<label>°</label>');

    const filterHtml = filterTemplate({ locale: zh });
    expect(filterHtml).toContain('复古');

    const compHtml = compressTemplate({ locale: zh, makeSvgIcon });
    expect(compHtml).toContain('<div class="tie-compress-stats">');
    expect(compHtml).not.toContain('color: #ffffff');
  });

  test('Compress 体积增大时自动施加警示类 is-size-increased', () => {
    const root = document.createElement('div');
    const compUi = new CompressUi(root, {
      locale: new Locale(zhCN),
      makeSvgIcon: () => '<svg></svg>',
      menuBarPosition: 'top',
      usageStatistics: false,
    });

    compUi.updateStats({ originalSize: 1000, compressedSize: 1200, reductionRate: -20 });
    expect(root.querySelector('.tie-compress-stats').classList.contains('is-size-increased')).toBe(
      true
    );

    compUi.updateStats({ originalSize: 1000, compressedSize: 600, reductionRate: 40 });
    expect(root.querySelector('.tie-compress-stats').classList.contains('is-size-increased')).toBe(
      false
    );

    compUi.destroy();
  });

  test('画笔支持 1px 精细线宽并开启实时事件，马赛克开启实时事件', () => {
    expect(defaultDrawRangeValues.min).toBe(1);
    expect(defaultDrawRangeValues.realTimeEvent).toBe(true);
    expect(defaultMosaicSizeRangeValues.realTimeEvent).toBe(true);
  });
});
