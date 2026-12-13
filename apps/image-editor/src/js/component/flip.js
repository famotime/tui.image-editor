import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import Component from '@/interface/component';
import { componentNames, rejectMessages } from '@/consts';

/**
 * Flip
 * @class Flip
 * @param {Graphics} graphics - Graphics instance
 * @extends {Component}
 * @ignore
 */
class Flip extends Component {
  constructor(graphics) {
    super(componentNames.FLIP, graphics);
  }

  getCurrentSetting(targetId) {
    const target = this.getTargetImageObject(targetId);
    if (target) {
      return {
        flipX: !!target.flipX,
        flipY: !!target.flipY,
        targetId: target.id,
      };
    }

    const canvasImage = this.getCanvasImage();

    return {
      flipX: canvasImage ? !!canvasImage.flipX : false,
      flipY: canvasImage ? !!canvasImage.flipY : false,
    };
  }

  /**
   * Set flipX, flipY
   * @param {{flipX: Boolean, flipY: Boolean, targetId?: number|null}} newSetting - Flip setting
   * @returns {Promise}
   */
  set(newSetting) {
    const target = this.getTargetImageObject(newSetting.targetId);
    if (target) {
      const isChangingFlipX = !!target.flipX !== !!newSetting.flipX;
      const isChangingFlipY = !!target.flipY !== !!newSetting.flipY;

      if (!isChangingFlipX && !isChangingFlipY) {
        return Promise.reject(rejectMessages.flip);
      }

      const nextAngle =
        isChangingFlipX !== isChangingFlipY
          ? parseFloat((target.angle || 0) * -1)
          : target.angle || 0;

      target.set({
        flipX: newSetting.flipX,
        flipY: newSetting.flipY,
        angle: nextAngle,
      });
      target.setCoords();
      this.getCanvas().renderAll();

      return Promise.resolve({
        flipX: target.flipX,
        flipY: target.flipY,
        angle: target.angle,
      });
    }

    const canvasImage = this.getCanvasImage();
    if (!canvasImage) {
      return Promise.reject(rejectMessages.loadImage);
    }

    const setting = this.getCurrentSetting();
    const isChangingFlipX = setting.flipX !== newSetting.flipX;
    const isChangingFlipY = setting.flipY !== newSetting.flipY;

    if (!isChangingFlipX && !isChangingFlipY) {
      return Promise.reject(rejectMessages.flip);
    }

    extend(setting, newSetting);
    this.setImageProperties(setting, true);
    this._invertAngle(isChangingFlipX, isChangingFlipY);
    this._flipObjects(isChangingFlipX, isChangingFlipY);

    return Promise.resolve({
      flipX: setting.flipX,
      flipY: setting.flipY,
      angle: this.getCanvasImage().angle,
    });
  }

  /**
   * Invert image angle for flip
   * @param {boolean} isChangingFlipX - Change flipX
   * @param {boolean} isChangingFlipY - Change flipY
   */
  _invertAngle(isChangingFlipX, isChangingFlipY) {
    const canvasImage = this.getCanvasImage();
    let { angle } = canvasImage;

    if (isChangingFlipX) {
      angle *= -1;
    }
    if (isChangingFlipY) {
      angle *= -1;
    }
    canvasImage.rotate(parseFloat(angle)).setCoords(); // parseFloat for -0 to 0
  }

  /**
   * Flip objects
   * @param {boolean} isChangingFlipX - Change flipX
   * @param {boolean} isChangingFlipY - Change flipY
   * @private
   */
  _flipObjects(isChangingFlipX, isChangingFlipY) {
    const canvas = this.getCanvas();

    if (isChangingFlipX) {
      canvas.forEachObject((obj) => {
        const center = obj.getCenterPoint();
        obj.set({
          angle: parseFloat(obj.angle * -1),
          flipX: !obj.flipX,
        });
        obj.setPositionByOrigin(
          new fabric.Point(canvas.width - center.x, center.y),
          'center',
          'center'
        );
        obj.setCoords();
      });
    }
    if (isChangingFlipY) {
      canvas.forEachObject((obj) => {
        const center = obj.getCenterPoint();
        obj.set({
          angle: parseFloat(obj.angle * -1),
          flipY: !obj.flipY,
        });
        obj.setPositionByOrigin(
          new fabric.Point(center.x, canvas.height - center.y),
          'center',
          'center'
        );
        obj.setCoords();
      });
    }
    canvas.renderAll();
  }

  /**
   * Reset flip settings
   * @param {number} [targetId] - target object id
   * @returns {Promise}
   */
  reset(targetId) {
    const current = this.getCurrentSetting(targetId);

    return this.set({
      flipX: false,
      flipY: false,
      targetId: current.targetId,
    });
  }

  /**
   * Flip x
   * @param {number} [targetId] - target object id
   * @returns {Promise}
   */
  flipX(targetId) {
    const current = this.getCurrentSetting(targetId);

    return this.set({
      flipX: !current.flipX,
      flipY: current.flipY,
      targetId: current.targetId,
    });
  }

  /**
   * Flip y
   * @param {number} [targetId] - target object id
   * @returns {Promise}
   */
  flipY(targetId) {
    const current = this.getCurrentSetting(targetId);

    return this.set({
      flipX: current.flipX,
      flipY: !current.flipY,
      targetId: current.targetId,
    });
  }
}

export default Flip;
