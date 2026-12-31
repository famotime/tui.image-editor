import { fabric } from 'fabric';
import Component from '@/interface/component';
import { componentNames } from '@/consts';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';

/**
 * Image Rotation component
 * @class Rotation
 * @extends {Component}
 * @param {Graphics} graphics - Graphics instance
 * @ignore
 */
class Rotation extends Component {
  constructor(graphics) {
    super(componentNames.ROTATION, graphics);
    this._artboardAngle = 0;
  }

  /**
   * Reset artboard angle tracking state (called when loading a new base image)
   */
  resetState() {
    this._artboardAngle = 0;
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

  getCurrentAngle(targetId) {
    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;
    if (!legacyCanvasImage) {
      const target = this._resolveUnlockedTarget(targetId);
      if (target) {
        return target.angle || 0;
      }

      return this._artboardAngle || 0;
    }

    const target = this.getTargetImageObject(targetId);
    if (target) {
      return target.angle || 0;
    }

    return legacyCanvasImage.angle || 0;
  }

  /**
   * Set angle of the image or active layer / whole artboard
   *
   * @param {number} angle - Angle value
   * @param {number} [targetId] - target object id
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  setAngle(angle, targetId) {
    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;
    const canvas = this.getCanvas();
    const target = !legacyCanvasImage
      ? this._resolveUnlockedTarget(targetId)
      : this.getTargetImageObject(targetId);

    if (target) {
      angle %= 360;
      target.set({ angle }).setCoords();
      canvas.renderAll();

      return Promise.resolve(angle);
    }

    const oldAngle = this.getCurrentAngle() % 360;
    angle %= 360;

    if (!legacyCanvasImage) {
      const size = this.graphics.getCanvasSize
        ? this.graphics.getCanvasSize()
        : { width: canvas.width, height: canvas.height };
      const center = new fabric.Point((size.width || 0) / 2, (size.height || 0) / 2);
      this._artboardAngle = angle;
      this._rotateForEachObject(center, center, angle - oldAngle);

      return Promise.resolve(angle);
    }

    const canvasImage = legacyCanvasImage;
    const oldImageCenter = canvasImage.getCenterPoint();
    canvasImage.set({ angle }).setCoords();
    this.adjustCanvasDimension();
    const newImageCenter = canvasImage.getCenterPoint();
    this._rotateForEachObject(oldImageCenter, newImageCenter, angle - oldAngle);

    return Promise.resolve(angle);
  }

  /**
   * Rotate for each object
   * @param {fabric.Point} oldImageCenter - Image center point before rotation
   * @param {fabric.Point} newImageCenter - Image center point after rotation
   * @param {number} angleDiff - Image angle difference after rotation
   * @private
   */
  _rotateForEachObject(oldImageCenter, newImageCenter, angleDiff) {
    const canvas = this.getCanvas();
    const centerDiff = {
      x: oldImageCenter.x - newImageCenter.x,
      y: oldImageCenter.y - newImageCenter.y,
    };

    const legacyCanvasImage = this.graphics ? this.graphics.canvasImage : null;
    canvas.forEachObject((obj) => {
      if (obj !== legacyCanvasImage && !isManageableLayerObject(obj)) {
        return;
      }
      const objCenter = obj.getCenterPoint();
      const radian = fabric.util.degreesToRadians(angleDiff);
      const newObjCenter = fabric.util.rotatePoint(objCenter, oldImageCenter, radian);

      obj.set({
        angle: (obj.angle + angleDiff) % 360,
      });
      obj.setPositionByOrigin(
        new fabric.Point(newObjCenter.x - centerDiff.x, newObjCenter.y - centerDiff.y),
        'center',
        'center'
      );
      obj.setCoords();
    });
    canvas.renderAll();
  }

  /**
   * Rotate the image
   * @param {number} additionalAngle - Additional angle
   * @param {number} [targetId] - target object id
   * @returns {Promise}
   */
  rotate(additionalAngle, targetId) {
    const current = this.getCurrentAngle(targetId);

    return this.setAngle(current + additionalAngle, targetId);
  }
}

export default Rotation;
