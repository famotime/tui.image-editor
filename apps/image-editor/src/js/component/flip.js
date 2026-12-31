import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import Component from '@/interface/component';
import { componentNames, rejectMessages } from '@/consts';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';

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
    this._artboardFlipX = false;
    this._artboardFlipY = false;
  }

  /**
   * Reset artboard flip tracking state (called when loading a new base image)
   */
  resetState() {
    this._artboardFlipX = false;
    this._artboardFlipY = false;
  }

  /**
   * Resolve unlocked target object in decoupled artboard mode
   * @param {number|null} [targetId] - Explicit object id
   * @returns {fabric.Object|null}
   * @private
   */
  _resolveUnlockedTarget(targetId) {
    const canvas = this.getCanvas();
    const explicit =
      typeof targetId !== 'undefined' && targetId !== null
        ? this.graphics.getObject(targetId)
        : null;
    const candidate = explicit || (canvas ? canvas.getActiveObject() : null);

    return candidate && !candidate.__isLayerLocked ? candidate : null;
  }

  getCurrentSetting(targetId) {
    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;
    if (!legacyCanvasImage) {
      const target = this._resolveUnlockedTarget(targetId);

      if (target) {
        return {
          flipX: !!target.flipX,
          flipY: !!target.flipY,
          targetId: target.id,
        };
      }

      return {
        flipX: Boolean(this._artboardFlipX),
        flipY: Boolean(this._artboardFlipY),
      };
    }

    const target = this.getTargetImageObject(targetId);
    if (target) {
      return {
        flipX: !!target.flipX,
        flipY: !!target.flipY,
        targetId: target.id,
      };
    }

    return {
      flipX: !!legacyCanvasImage.flipX,
      flipY: !!legacyCanvasImage.flipY,
    };
  }

  /**
   * Set flipX, flipY
   * @param {{flipX: Boolean, flipY: Boolean, targetId?: number|null}} newSetting - Flip setting
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  set(newSetting) {
    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;
    const canvas = this.getCanvas();
    const activeTarget = !legacyCanvasImage
      ? this._resolveUnlockedTarget(newSetting.targetId)
      : this.getTargetImageObject(newSetting.targetId);

    const target = activeTarget;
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
      canvas.renderAll();

      return Promise.resolve({
        flipX: target.flipX,
        flipY: target.flipY,
        angle: target.angle,
      });
    }

    if (!legacyCanvasImage) {
      const artboard = this.graphics.getCanvasSize
        ? this.graphics.getCanvasSize()
        : { width: 0, height: 0 };
      if (!artboard.width && !canvas.getObjects().length) {
        return Promise.reject(rejectMessages.loadImage);
      }
      const nextFlipX = Boolean(newSetting.flipX);
      const nextFlipY = Boolean(newSetting.flipY);
      const isChangingFlipX = Boolean(this._artboardFlipX) !== nextFlipX;
      const isChangingFlipY = Boolean(this._artboardFlipY) !== nextFlipY;

      if (!isChangingFlipX && !isChangingFlipY) {
        return Promise.reject(rejectMessages.flip);
      }

      this._artboardFlipX = nextFlipX;
      this._artboardFlipY = nextFlipY;
      this._flipObjects(isChangingFlipX, isChangingFlipY);

      return Promise.resolve({
        flipX: nextFlipX,
        flipY: nextFlipY,
        angle: 0,
      });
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
    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;

    if (isChangingFlipX) {
      canvas.forEachObject((obj) => {
        if (obj !== legacyCanvasImage && !isManageableLayerObject(obj)) {
          return;
        }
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
        if (obj !== legacyCanvasImage && !isManageableLayerObject(obj)) {
          return;
        }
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
