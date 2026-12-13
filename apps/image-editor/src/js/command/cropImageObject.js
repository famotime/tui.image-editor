import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { clamp } from '@/basicUtil';
import { captureImageCropState, getImageNaturalSize } from '@/helper/imageCropHelper';

function resolveNonDestructiveCropProps(targetObj, cropInput) {
  if (typeof cropInput.cropX === 'number' && typeof cropInput.cropY === 'number') {
    return {
      cropX: cropInput.cropX,
      cropY: cropInput.cropY,
      width: cropInput.width,
      height: cropInput.height,
      left: typeof cropInput.left === 'number' ? cropInput.left : targetObj.left,
      top: typeof cropInput.top === 'number' ? cropInput.top : targetObj.top,
      scaleX: typeof cropInput.scaleX === 'number' ? cropInput.scaleX : targetObj.scaleX,
      scaleY: typeof cropInput.scaleY === 'number' ? cropInput.scaleY : targetObj.scaleY,
    };
  }

  // Convert bounding-rect crop (from Cropzone) into non-destructive cropX/cropY
  const natural = getImageNaturalSize(targetObj);
  const scaleX = targetObj.scaleX || 1;
  const scaleY = targetObj.scaleY || 1;
  const bound = targetObj.getBoundingRect
    ? targetObj.getBoundingRect()
    : {
        left: targetObj.left || 0,
        top: targetObj.top || 0,
        width: (targetObj.width || 1) * scaleX,
        height: (targetObj.height || 1) * scaleY,
      };

  const nextCropX = clamp(
    (targetObj.cropX || 0) + (cropInput.left - bound.left) / scaleX,
    0,
    Math.max(0, natural.width - 1)
  );
  const nextCropY = clamp(
    (targetObj.cropY || 0) + (cropInput.top - bound.top) / scaleY,
    0,
    Math.max(0, natural.height - 1)
  );
  const nextWidth = clamp((cropInput.width || 1) / scaleX, 1, natural.width - nextCropX);
  const nextHeight = clamp((cropInput.height || 1) / scaleY, 1, natural.height - nextCropY);

  const isCenteredX = targetObj.originX === 'center';
  const isCenteredY = targetObj.originY === 'center';
  const nextLeft = isCenteredX ? cropInput.left + cropInput.width / 2 : cropInput.left;
  const nextTop = isCenteredY ? cropInput.top + cropInput.height / 2 : cropInput.top;

  return {
    cropX: nextCropX,
    cropY: nextCropY,
    width: nextWidth,
    height: nextHeight,
    left: nextLeft,
    top: nextTop,
    scaleX,
    scaleY,
  };
}

const command = {
  name: commandNames.CROP_IMAGE_OBJECT,

  /**
   * Non-destructively crop an image object using cropX/cropY/width/height
   * @param {Graphics} graphics - Graphics instance
   * @param {number} id - object id
   * @param {Object} rect - crop rect or full non-destructive crop state
   * @param {Object} [prevState] - optional explicit pre-crop state (when already applied interactively)
   * @returns {Promise}
   */
  execute(graphics, id, rect, prevState) {
    const targetObj = graphics.getObject(id);
    if (!targetObj || !rect) {
      return Promise.reject(rejectMessages.noObject);
    }

    if (!this.isRedo) {
      const baseState =
        prevState && typeof prevState === 'object' && typeof prevState.width === 'number'
          ? { ...prevState }
          : captureImageCropState(targetObj);
      this.undoData = baseState;
    }

    const nextProps = resolveNonDestructiveCropProps(targetObj, rect);
    targetObj.set(nextProps);
    if (targetObj.setCoords) {
      targetObj.setCoords();
    }
    graphics.getCanvas().renderAll();

    return Promise.resolve(targetObj);
  },

  /**
   * Undo non-destructive crop
   * @param {Graphics} graphics - Graphics instance
   * @param {number} id - object id
   * @returns {Promise}
   */
  undo(graphics, id) {
    const targetObj = graphics.getObject(id);
    if (!targetObj || !this.undoData) {
      return Promise.reject(rejectMessages.noObject);
    }

    targetObj.set(this.undoData);
    if (targetObj.setCoords) {
      targetObj.setCoords();
    }
    graphics.getCanvas().renderAll();

    return Promise.resolve(targetObj);
  },
};

commandFactory.register(command);

export default command;
