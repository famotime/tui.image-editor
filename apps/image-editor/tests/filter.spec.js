import { fabric } from 'fabric';
import Graphics from '@/graphics';
import Filter from '@/component/filter';
import commandFactory from '@/factory/command';
import { commandNames } from '@/consts';
import '@/command/applyFilter';
import '@/command/removeFilter';

import img from 'fixtures/sampleImage.jpg';

describe('Filter', () => {
  const graphics = new Graphics(document.createElement('canvas'));
  const filter = new Filter(graphics);

  beforeEach(async () => {
    const image = new fabric.Image(img);
    jest.spyOn(image, 'applyFilters').mockReturnValue({});
    graphics.setCanvasImage('mockImage', image);

    await filter.add('colorFilter', {});
  });

  it('should add filter', () => {
    expect(filter.hasFilter('invert')).toBe(false);
    expect(filter.hasFilter('colorFilter')).toBe(true);
  });

  it('should remove added filter', async () => {
    await filter.remove('colorFilter');

    expect(filter.hasFilter('colorFilter')).toBe(false);
  });

  describe('dual-scope artboard mode', () => {
    it('should reject filter when no unlocked image is selected in decoupled mode', async () => {
      const localGraphics = new Graphics(document.createElement('canvas'));
      const localFilter = localGraphics.getComponent('FILTER');
      const localCanvas = localGraphics.getCanvas();
      localGraphics.setCanvasImage('', null);

      const firstImg = new fabric.Image(img);
      jest.spyOn(firstImg, 'applyFilters').mockReturnValue({});
      localCanvas.add(firstImg);
      localGraphics._addFabricObject(firstImg);
      localCanvas.discardActiveObject();

      await expect(localFilter.add('invert', {})).rejects.toBeDefined();
      expect(localFilter.hasFilter('invert', firstImg.id)).toBe(false);

      firstImg.__isLayerLocked = true;
      localCanvas.setActiveObject(firstImg);
      await expect(localFilter.add('invert', {})).rejects.toBeDefined();
    });

    it('should undo applyFilter on the original targetId even after selection changes', async () => {
      const localGraphics = new Graphics(document.createElement('canvas'));
      const localFilter = localGraphics.getComponent('FILTER');
      const localCanvas = localGraphics.getCanvas();
      localGraphics.setCanvasImage('', null);

      const imgA = new fabric.Image(img);
      const imgB = new fabric.Image(img);
      jest.spyOn(imgA, 'applyFilters').mockReturnValue({});
      jest.spyOn(imgB, 'applyFilters').mockReturnValue({});
      localCanvas.add(imgA, imgB);
      localGraphics._addFabricObject(imgA);
      localGraphics._addFabricObject(imgB);

      localCanvas.setActiveObject(imgA);
      const cmd = commandFactory.create(commandNames.APPLY_FILTER, 'invert', {});
      await cmd.execute(localGraphics, 'invert', {});
      expect(localFilter.hasFilter('invert', imgA.id)).toBe(true);

      localCanvas.setActiveObject(imgB);
      await cmd.undo(localGraphics, 'invert');
      expect(localFilter.hasFilter('invert', imgA.id)).toBe(false);
    });
  });
});
