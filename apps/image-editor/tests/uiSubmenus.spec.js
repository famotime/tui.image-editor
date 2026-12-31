import Annotation from '@/ui/annotation';
import Compress from '@/ui/compress';
import Crop from '@/ui/crop';
import Draw from '@/ui/draw';
import Eraser from '@/ui/eraser';
import Flip from '@/ui/flip';
import Icon from '@/ui/icon';
import Lasso from '@/ui/lasso';
import Mask from '@/ui/mask';
import Mosaic from '@/ui/mosaic';
import Resize from '@/ui/resize';
import Shape from '@/ui/shape';
import Text from '@/ui/text';

function makeOptions() {
  return {
    locale: { localize: (str) => str },
    makeSvgIcon: () => '<svg></svg>',
    menuBarPosition: 'bottom',
    usageStatistics: false,
  };
}

describe('UI Submenus', () => {
  let subMenuElement;

  beforeEach(() => {
    subMenuElement = document.createElement('div');
  });

  it('Annotation uses unified Range slider, updates config, and cleans up on destroy', () => {
    const ui = new Annotation(subMenuElement, makeOptions());
    let stepListener = null;
    const actions = {
      setShape: jest.fn(),
      setColor: jest.fn(),
      setTextColor: jest.fn(),
      setStep: jest.fn(),
      setFontSize: jest.fn(),
      onStepChanged: jest.fn((cb) => {
        stepListener = cb;
      }),
      offStepChanged: jest.fn(),
      modeChange: jest.fn(),
      stopDrawingMode: jest.fn(),
    };

    ui.addEvent(actions);
    expect(subMenuElement.querySelector('.custom-tui-slider')).toBeNull();
    expect(subMenuElement.querySelector('.tie-annotation-fontsize-range .tui-image-editor-virtual-range-pointer')).not.toBeNull();

    ui._els.fontSizeRange.value = 32;
    ui._els.fontSizeRange.trigger('change', 32, true);
    expect(ui.fontSize).toBe(32);
    expect(actions.setFontSize).toHaveBeenCalledWith(32);

    ui.setPersistentConfig({ shape: 'rect', fontSize: 40 });
    expect(ui._els.fontSizeRange.value).toBe(40);
    expect(ui._els.fontSizeRange.rangeInputElement.value).toBe('40');

    expect(stepListener).toEqual(expect.any(Function));
    ui.destroy();
    expect(actions.offStepChanged).toHaveBeenCalledWith(stepListener);
    expect(ui._els).toBeNull();
  });

  it('Crop applies, cancels, selects presets, and cleans up on destroy', () => {
    const ui = new Crop(subMenuElement, makeOptions());
    const actions = {
      crop: jest.fn(),
      cancel: jest.fn(),
      preset: jest.fn(),
      modeChange: jest.fn(),
      stopDrawingMode: jest.fn(),
    };
    ui.addEvent(actions);

    subMenuElement.querySelector('.tie-crop-preset-button .preset-3-2').click();
    expect(actions.preset).toHaveBeenCalledWith('preset-3-2');

    subMenuElement.querySelector('.tie-crop-button .apply').click();
    expect(actions.crop).toHaveBeenCalled();

    subMenuElement.querySelector('.tie-crop-button .cancel').click();
    expect(actions.cancel).toHaveBeenCalled();

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Flip dispatches flip actions and updates state classes', async () => {
    const ui = new Flip(subMenuElement, makeOptions());
    const actions = {
      flip: jest.fn(() => Promise.resolve({ flipX: true, flipY: false })),
    };
    ui.addEvent(actions);

    subMenuElement.querySelector('.tie-flip-button .flipX').click();
    await Promise.resolve();
    expect(actions.flip).toHaveBeenCalledWith('flipX');
    expect(ui.flipStatus).toBe(true);

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Draw switches draw mode, arrow type, and range width cleanly', () => {
    const ui = new Draw(subMenuElement, makeOptions());
    const actions = {
      setDrawMode: jest.fn(),
      setColor: jest.fn(),
      stopDrawingMode: jest.fn(),
      discardSelection: jest.fn(),
      changeSelectableAll: jest.fn(),
    };
    ui.addEvent(actions);

    subMenuElement.querySelector('.tie-draw-line-select-button .free').click();
    expect(actions.discardSelection).toHaveBeenCalled();
    expect(actions.setDrawMode).toHaveBeenCalledWith('free', expect.any(Object));

    ui._els.drawRange.value = 18;
    ui._els.drawRange.trigger('change');
    expect(ui.width).toBe(18);

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Eraser sets eraser mode and cleans up Range on destroy', () => {
    const ui = new Eraser(subMenuElement, makeOptions());
    const actions = {
      setEraserMode: jest.fn(),
      stopDrawingMode: jest.fn(),
    };
    ui.addEvent(actions);
    ui.changeStartMode();
    expect(actions.setEraserMode).toHaveBeenCalledWith(30);

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Lasso toggles rectangular/freehand mode and cleans up on destroy', () => {
    const ui = new Lasso(subMenuElement, makeOptions());
    const actions = {
      setLassoMode: jest.fn(),
      getLassoMode: jest.fn(() => 'rectangular'),
      stopDrawingMode: jest.fn(),
      discardSelection: jest.fn(),
    };
    ui.addEvent(actions);
    ui.changeStartMode();
    expect(actions.setLassoMode).toHaveBeenCalledWith('rectangular');

    ui.changeStandbyMode();
    expect(actions.stopDrawingMode).toHaveBeenCalled();

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Mosaic switches mosaic mode and cleans up Range instances on destroy', () => {
    const ui = new Mosaic(subMenuElement, makeOptions());
    const actions = {
      setMosaicMode: jest.fn(),
      changeMosaicSize: jest.fn(),
      changeMosaicBrushWidth: jest.fn(),
      stopDrawingMode: jest.fn(),
      discardSelection: jest.fn(),
      changeSelectableAll: jest.fn(),
    };
    ui.addEvent(actions);

    subMenuElement.querySelector('.tie-mosaic-type-select-button .rect').click();
    expect(actions.discardSelection).toHaveBeenCalled();
    expect(actions.setMosaicMode).toHaveBeenCalledWith('rect', expect.any(Object));

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Resize triggers preview/apply/cancel and cleans up Ranges on destroy', () => {
    const ui = new Resize(subMenuElement, makeOptions());
    const actions = {
      resize: jest.fn(),
      preview: jest.fn(),
      getCurrentDimensions: jest.fn(() => ({ width: 800, height: 600 })),
      modeChange: jest.fn(),
      stopDrawingMode: jest.fn(),
      lockAspectRatio: jest.fn(),
      reset: jest.fn(),
      resetZoom: jest.fn(),
    };
    ui.addEvent(actions);
    ui.changeStartMode();
    expect(actions.modeChange).toHaveBeenCalledWith('resize');

    ui._els.widthRange.value = 400;
    ui._els.widthRange.trigger('change');
    expect(actions.preview).toHaveBeenCalledWith('width', 400, true);

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Compress updates quality/stats and cleans up timers and listeners on destroy', () => {
    const ui = new Compress(subMenuElement, makeOptions());
    const actions = {
      resetZoom: jest.fn(),
      modeChange: jest.fn(),
      start: jest.fn(() => Promise.resolve(null)),
      end: jest.fn(),
      update: jest.fn(() => Promise.resolve(null)),
      apply: jest.fn(),
      cancel: jest.fn(),
      stopDrawingMode: jest.fn(),
    };
    ui.addEvent(actions);
    ui.updateStats({ originalSize: 1000, compressedSize: 400, reductionRate: 60 });
    expect(subMenuElement.querySelector('.tie-compress-stats-text').innerText).toContain('-60%');

    subMenuElement.querySelector('.tie-compress-button .cancel').click();
    expect(actions.cancel).toHaveBeenCalled();

    ui.destroy();
    expect(ui._els).toBeNull();
  });

  it('Shape, Text, Icon, and Mask bind actions and clean up on destroy', () => {
    const shapeEl = document.createElement('div');
    const shapeUi = new Shape(shapeEl, makeOptions());
    const shapeActions = {
      changeShape: jest.fn(),
      setDrawingShape: jest.fn(),
      stopDrawingMode: jest.fn(),
      discardSelection: jest.fn(),
      changeSelectableAll: jest.fn(),
      setShapeModeSelectable: jest.fn(),
      modeChange: jest.fn(),
    };
    shapeUi.addEvent(shapeActions);
    expect(shapeEl.querySelectorAll('.tie-shape-button svg').length).toBe(3);
    expect(shapeEl.querySelector('.tie-shape-button .triangle polygon')).not.toBeNull();

    shapeUi.changeStartMode();
    expect(shapeEl.querySelector('.tie-shape-button .rect').classList.contains('active')).toBe(
      true
    );
    expect(shapeActions.discardSelection).toHaveBeenCalledTimes(1);
    expect(shapeActions.setShapeModeSelectable).toHaveBeenCalledTimes(1);

    shapeEl.querySelector('.tie-shape-button .triangle').click();
    expect(shapeEl.querySelector('.tie-shape-button .triangle').classList.contains('active')).toBe(
      true
    );
    expect(shapeEl.querySelector('.tie-shape-button .rect').classList.contains('active')).toBe(
      false
    );
    expect(shapeActions.setShapeModeSelectable).toHaveBeenCalledTimes(2);

    shapeEl.querySelector('.tie-shape-button .triangle').click();
    expect(shapeEl.querySelector('.tie-shape-button .triangle').classList.contains('active')).toBe(
      false
    );
    expect(shapeActions.changeSelectableAll).toHaveBeenCalledWith(true);

    shapeUi.changeStartMode(false);
    expect(shapeActions.discardSelection).toHaveBeenCalledTimes(3);

    shapeUi.destroy();
    expect(shapeUi._els).toBeNull();

    const textActions = { changeTextStyle: jest.fn() };
    const textUi = new Text(document.createElement('div'), makeOptions());
    textUi.addEvent(textActions);
    textUi._els.textEffectButton.querySelector('.bold').click();
    expect(textActions.changeTextStyle).toHaveBeenCalledWith({ fontWeight: 'bold' });
    textUi.destroy();
    expect(textUi._els).toBeNull();

    const iconActions = {
      registerDefaultIcons: jest.fn(),
      registerCustomIcon: jest.fn(),
      addIcon: jest.fn(),
      cancelAddIcon: jest.fn(),
      changeColor: jest.fn(),
      changeSelectableAll: jest.fn(),
      setIconModeSelectable: jest.fn(),
      discardSelection: jest.fn(),
      stopDrawingMode: jest.fn(),
      endHandMode: jest.fn(),
    };
    const iconEl = document.createElement('div');
    const iconUi = new Icon(iconEl, makeOptions());
    iconUi.addEvent(iconActions);
    iconUi.changeStartMode();
    expect(iconActions.endHandMode).toHaveBeenCalledTimes(1);
    expect(iconActions.setIconModeSelectable).toHaveBeenCalledTimes(1);

    iconEl.querySelector('.tie-icon-add-button [data-icontype="icon-star"]').click();
    expect(iconActions.endHandMode).toHaveBeenCalledTimes(2);
    expect(iconActions.setIconModeSelectable).toHaveBeenCalledTimes(2);
    expect(iconActions.addIcon).toHaveBeenLastCalledWith('icon-star', expect.any(String));

    iconEl.querySelector('.tie-icon-add-button [data-icontype="icon-star"]').click();
    expect(iconActions.cancelAddIcon).toHaveBeenCalled();

    iconUi.destroy();
    expect(iconUi._els).toBeNull();

    const maskActions = {
      loadImageFromURL: jest.fn(),
      applyFilter: jest.fn(),
    };
    const maskUi = new Mask(document.createElement('div'), makeOptions());
    maskUi.addEvent(maskActions);
    maskUi._els.applyButton.click();
    expect(maskActions.applyFilter).not.toHaveBeenCalled();
    maskUi._els.applyButton.classList.add('active');
    maskUi._els.applyButton.click();
    expect(maskActions.applyFilter).toHaveBeenCalled();
    maskUi.destroy();
    expect(maskUi._els).toBeNull();
  });
});
