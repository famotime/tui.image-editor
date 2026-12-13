import DrawingMode from '@/interface/drawingMode';
import { drawingModes, componentNames as components } from '@/consts';

/**
 * CompressDrawingMode class
 * @class
 * @ignore
 */
class CompressDrawingMode extends DrawingMode {
  constructor() {
    super(drawingModes.COMPRESS);
  }

  /**
   * start this drawing mode
   * @param {Graphics} graphics - Graphics instance
   * @override
   */
  start(graphics, options) {
    const compress = graphics.getComponent(components.COMPRESS);
    if (compress && options) {
      compress.start(options);
    }
  }

  /**
   * stop this drawing mode
   * @param {Graphics} graphics - Graphics instance
   * @override
   */
  end(graphics) {
    const compress = graphics.getComponent(components.COMPRESS);
    if (compress) {
      compress.end();
    }
  }
}

export default CompressDrawingMode;
