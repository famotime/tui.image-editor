import { fabric } from 'fabric';
import { getObjectWorldBounds, isManageableLayerObject } from '@/helper/artboardClipHelper';
import { getImageNaturalSize } from '@/helper/imageCropHelper';
import { getObjectSnapBounds } from '@/helper/snapGuideHelper';

const ANGLE_EPSILON = 0.01;
const TRIM_EPSILON = 0.5;

/**
 * Determine whether an object is an unrotated image eligible for non-destructive short-edge crop
 * @param {fabric.Object} obj - Fabric object
 * @returns {boolean}
 */
export function isTrimmableImage(obj) {
  if (!obj || obj.type !== 'image') {
    return false;
  }
  const normalizedAngle = (((obj.angle || 0) % 360) + 360) % 360;

  return normalizedAngle <= ANGLE_EPSILON || Math.abs(360 - normalizedAngle) <= ANGLE_EPSILON;
}

export function getSelectedImageLayers(canvas) {
  if (!canvas || !canvas.getActiveObject) {
    return [];
  }
  const active = canvas.getActiveObject();
  if (!active) {
    return [];
  }
  if (active.type === 'activeSelection' && active.getObjects) {
    return active
      .getObjects()
      .filter((obj) => isManageableLayerObject(obj) && obj.type === 'image');
  }
  if (isManageableLayerObject(active) && active.type === 'image') {
    return [active];
  }

  return [];
}

/**
 * Collect all visible, unlocked image layers ordered top-to-bottom as shown in the layer panel
 * @param {fabric.Canvas} canvas - Fabric canvas
 * @returns {Array.<fabric.Object>}
 */
export function getStitchableImageLayers(canvas) {
  if (!canvas || !canvas.getObjects) {
    return [];
  }

  return canvas
    .getObjects()
    .filter(
      (obj) =>
        isManageableLayerObject(obj) &&
        obj.visible !== false &&
        obj.selectable !== false &&
        obj.type === 'image'
    )
    .reverse();
}

/**
 * Resolve target objects on canvas by explicit ids, active selection, or default layer filter
 * @param {fabric.Canvas} canvas - Fabric canvas
 * @param {Array.<string|number>|null} [targetIds=null] - Optional layer ids
 * @param {boolean} [imagesOnly=false] - Whether to resolve stitch targets (panel top-to-bottom order)
 * @returns {Array.<fabric.Object>}
 */
export function resolveArrangeTargets(canvas, targetIds = null, imagesOnly = false) {
  if (!canvas || !canvas.getObjects) {
    return [];
  }

  const all = canvas.getObjects().filter(isManageableLayerObject);
  const ordered = imagesOnly ? all.slice().reverse() : all;

  if (Array.isArray(targetIds) && targetIds.length > 0) {
    const idSet = new Set(targetIds.map((id) => String(id)));

    return ordered.filter((obj) => idSet.has(String(obj.id || obj.__fe_id)));
  }

  const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
  if (active && active.type === 'activeSelection' && active.getObjects) {
    const selectedSet = new Set(active.getObjects().filter(isManageableLayerObject));
    const selected = ordered.filter((obj) => selectedSet.has(obj));

    if (!imagesOnly || selected.length >= 2) {
      return selected;
    }
  }
  if (!imagesOnly && active && isManageableLayerObject(active)) {
    return [active];
  }

  if (imagesOnly) {
    return getStitchableImageLayers(canvas);
  }

  return ordered.filter((obj) => obj.visible !== false && obj.selectable !== false);
}

/**
 * Resolve target dimension when normalize mode is enabled
 * @param {Array.<number>} sizes - Array of widths or heights
 * @param {string} normalize - 'none' | 'matchFirst' | 'matchMin' | 'matchMax'
 * @returns {number|null}
 */
function resolveNormalizedSize(sizes, normalize) {
  if (!sizes.length || !normalize || normalize === 'none') {
    return null;
  }
  if (normalize === 'matchFirst') {
    return sizes[0];
  }
  if (normalize === 'matchMin') {
    return Math.min(...sizes);
  }
  if (normalize === 'matchMax') {
    return Math.max(...sizes);
  }

  return null;
}

function computeCenteredCropForTarget(
  obj,
  isHorizontal,
  targetCrossSize,
  currentWidth,
  currentHeight
) {
  if (!targetCrossSize || !isTrimmableImage(obj)) {
    return null;
  }
  const currentCross = isHorizontal ? currentHeight : currentWidth;
  if (currentCross <= targetCrossSize + TRIM_EPSILON) {
    return null;
  }

  const trimTotalWorld = currentCross - targetCrossSize;
  const trimHalfWorld = trimTotalWorld / 2;

  if (isHorizontal) {
    const scaleY = Math.abs(obj.scaleY || 1);
    const nextCropY = (obj.cropY || 0) + trimHalfWorld / scaleY;
    const nextHeight = Math.max(1, (obj.height || 1) - trimTotalWorld / scaleY);

    return {
      cropX: obj.cropX || 0,
      cropY: nextCropY,
      width: obj.width || 1,
      height: nextHeight,
      displayWidth: currentWidth,
      displayHeight: targetCrossSize,
    };
  }

  const scaleX = Math.abs(obj.scaleX || 1);
  const nextCropX = (obj.cropX || 0) + trimHalfWorld / scaleX;
  const nextWidth = Math.max(1, (obj.width || 1) - trimTotalWorld / scaleX);

  return {
    cropX: nextCropX,
    cropY: obj.cropY || 0,
    width: nextWidth,
    height: obj.height || 1,
    displayWidth: targetCrossSize,
    displayHeight: currentHeight,
  };
}

/**
 * Compute stitch layout placements for an ordered list of layers
 * @param {Array.<fabric.Object>} objects - Layers to stitch
 * @param {Object} [options] - Stitch options
 *   @param {string} [options.direction='horizontal'] - 'horizontal' | 'vertical'
 *   @param {number} [options.gap=0] - Pixel gap between stitched images
 *   @param {string} [options.normalize='none'] - 'none' | 'matchFirst' | 'matchMin' | 'matchMax' | 'cropToMin'
 *   @param {string} [options.crossAlign='center'] - 'start' | 'center' | 'end'
 * @returns {{placements: Array, artboardWidth: number, artboardHeight: number}|null}
 */
// eslint-disable-next-line complexity
export function computeStitchLayout(
  objects,
  { direction = 'horizontal', gap = 0, normalize = 'none', crossAlign = 'center' } = {}
) {
  if (!Array.isArray(objects) || objects.length === 0) {
    return null;
  }

  const safeGap = Math.max(0, Number(gap) || 0);
  const isHorizontal = direction !== 'vertical';
  const isCropToMin = normalize === 'cropToMin';

  const metrics = objects.map((obj) => {
    const b = getObjectSnapBounds(obj);

    return {
      obj,
      scaleX: obj.scaleX || 1,
      scaleY: obj.scaleY || 1,
      width: Math.max(1, b.width),
      height: Math.max(1, b.height),
    };
  });

  const cropSizes = isCropToMin
    ? metrics.filter((m) => isTrimmableImage(m.obj)).map((m) => (isHorizontal ? m.height : m.width))
    : [];
  const cropTargetCross = cropSizes.length >= 2 ? Math.min(...cropSizes) : null;

  const targetCrossSize = isCropToMin
    ? null
    : resolveNormalizedSize(
        metrics.map((m) => (isHorizontal ? m.height : m.width)),
        normalize
      );

  const scaledItems = metrics.map((m) => {
    if (isCropToMin && cropTargetCross) {
      const crop = computeCenteredCropForTarget(
        m.obj,
        isHorizontal,
        cropTargetCross,
        m.width,
        m.height
      );

      return {
        obj: m.obj,
        scaleX: m.scaleX,
        scaleY: m.scaleY,
        width: crop ? crop.displayWidth : m.width,
        height: crop ? crop.displayHeight : m.height,
        crop,
      };
    }

    let ratio = 1;
    if (targetCrossSize && targetCrossSize > 0) {
      const currentCross = isHorizontal ? m.height : m.width;
      ratio = currentCross > 0 ? targetCrossSize / currentCross : 1;
    }

    return {
      obj: m.obj,
      scaleX: m.scaleX * ratio,
      scaleY: m.scaleY * ratio,
      width: m.width * ratio,
      height: m.height * ratio,
      crop: null,
    };
  });

  const maxCross = Math.max(
    ...scaledItems.map((item) => (isHorizontal ? item.height : item.width))
  );
  let cursor = 0;
  let totalMain = 0;

  const placements = scaledItems.map((item, idx) => {
    if (idx > 0) {
      cursor += safeGap;
    }
    const crossSize = isHorizontal ? item.height : item.width;
    let crossOffset = 0;
    if (crossAlign === 'center') {
      crossOffset = (maxCross - crossSize) / 2;
    } else if (crossAlign === 'end') {
      crossOffset = maxCross - crossSize;
    }

    const left = isHorizontal ? cursor : crossOffset;
    const top = isHorizontal ? crossOffset : cursor;

    cursor += isHorizontal ? item.width : item.height;
    totalMain = cursor;

    return {
      obj: item.obj,
      targetLeft: left,
      targetTop: top,
      scaleX: item.scaleX,
      scaleY: item.scaleY,
      crop: item.crop,
    };
  });

  return {
    placements,
    artboardWidth: Math.max(1, Math.round(isHorizontal ? totalMain : maxCross)),
    artboardHeight: Math.max(1, Math.round(isHorizontal ? maxCross : totalMain)),
  };
}

/**
 * Compute non-destructive crop operation for a single image to fit a world-space interval on one axis
 * @param {fabric.Image} img - Target unrotated image
 * @param {'horizontal'|'vertical'} axis - Axis to trim ('horizontal' trims width, 'vertical' trims height)
 * @param {number} spanStart - World interval start (left or top)
 * @param {number} spanEnd - World interval end (right or bottom)
 * @param {{left: number, top: number, width: number, height: number}} [precomputedBounds] - Optional bounds
 * @returns {Object|null} Crop operation or null when no trim is needed
 */
// eslint-disable-next-line complexity
export function computeImageCropToWorldSpan(img, axis, spanStart, spanEnd, precomputedBounds) {
  if (!isTrimmableImage(img) || spanEnd - spanStart < 1) {
    return null;
  }
  const bound = precomputedBounds || getObjectWorldBounds(img);

  if (axis === 'horizontal') {
    const trimLeftWorld = Math.max(0, spanStart - bound.left);
    const trimRightWorld = Math.max(0, bound.left + bound.width - spanEnd);
    if (trimLeftWorld < TRIM_EPSILON && trimRightWorld < TRIM_EPSILON) {
      return null;
    }
    const scaleX = Math.abs(img.scaleX || 1);
    const trimLeftSrc = trimLeftWorld / scaleX;
    const trimRightSrc = trimRightWorld / scaleX;
    const cropShift = img.flipX ? trimRightSrc : trimLeftSrc;

    return {
      obj: img,
      cropX: (img.cropX || 0) + cropShift,
      cropY: img.cropY || 0,
      width: Math.max(1, (img.width || 1) - trimLeftSrc - trimRightSrc),
      height: img.height || 1,
      targetLeft: bound.left + trimLeftWorld,
      targetTop: bound.top,
    };
  }

  const trimTopWorld = Math.max(0, spanStart - bound.top);
  const trimBottomWorld = Math.max(0, bound.top + bound.height - spanEnd);
  if (trimTopWorld < TRIM_EPSILON && trimBottomWorld < TRIM_EPSILON) {
    return null;
  }
  const scaleY = Math.abs(img.scaleY || 1);
  const trimTopSrc = trimTopWorld / scaleY;
  const trimBottomSrc = trimBottomWorld / scaleY;
  const cropShift = img.flipY ? trimBottomSrc : trimTopSrc;

  return {
    obj: img,
    cropX: img.cropX || 0,
    cropY: (img.cropY || 0) + cropShift,
    width: img.width || 1,
    height: Math.max(1, (img.height || 1) - trimTopSrc - trimBottomSrc),
    targetLeft: bound.left,
    targetTop: bound.top + trimTopWorld,
  };
}

function getOverlapSpan(items, axis) {
  if (axis === 'horizontal') {
    const start = Math.max(...items.map((item) => item.bound.left));
    const end = Math.min(...items.map((item) => item.bound.left + item.bound.width));

    return { start, end, size: end - start };
  }
  const start = Math.max(...items.map((item) => item.bound.top));
  const end = Math.min(...items.map((item) => item.bound.top + item.bound.height));

  return { start, end, size: end - start };
}

function inferTrimAxis(items, preferredAxis) {
  if (preferredAxis === 'horizontal' || preferredAxis === 'vertical') {
    return preferredAxis;
  }
  const centerXs = items.map((item) => item.bound.left + item.bound.width / 2);
  const centerYs = items.map((item) => item.bound.top + item.bound.height / 2);
  const spanX = Math.max(...centerXs) - Math.min(...centerXs);
  const spanY = Math.max(...centerYs) - Math.min(...centerYs);
  const primaryAxis = spanX >= spanY ? 'vertical' : 'horizontal';
  const fallbackAxis = primaryAxis === 'vertical' ? 'horizontal' : 'vertical';

  const primarySpan = getOverlapSpan(items, primaryAxis);
  if (primarySpan.size >= 1) {
    return primaryAxis;
  }
  const fallbackSpan = getOverlapSpan(items, fallbackAxis);

  return fallbackSpan.size >= 1 ? fallbackAxis : primaryAxis;
}

/**
 * Compute short-edge trim plan along the common overlapping interval of aligned images
 * @param {Array.<fabric.Object>} objects - Candidate objects
 * @param {'horizontal'|'vertical'|null} [preferredAxis=null] - Preferred trim axis from last align/stitch
 * @returns {{status: 'ready'|'insufficient'|'noOverlap'|'alreadyAligned', axis: 'horizontal'|'vertical'|null, targetSize: number, spanStart: number, spanEnd: number, operations: Array}}
 */
export function computeTrimOverlapPlan(objects, preferredAxis = null) {
  const images = Array.isArray(objects) ? objects.filter(isTrimmableImage) : [];
  if (images.length < 2) {
    return {
      status: 'insufficient',
      axis: preferredAxis,
      targetSize: 0,
      spanStart: 0,
      spanEnd: 0,
      operations: [],
    };
  }

  const items = images.map((obj) => ({ obj, bound: getObjectWorldBounds(obj) }));
  const axis = inferTrimAxis(items, preferredAxis);
  const span = getOverlapSpan(items, axis);

  if (span.size < 1) {
    return {
      status: 'noOverlap',
      axis,
      targetSize: 0,
      spanStart: span.start,
      spanEnd: span.end,
      operations: [],
    };
  }

  const operations = items
    .map(({ obj, bound }) => computeImageCropToWorldSpan(obj, axis, span.start, span.end, bound))
    .filter(Boolean);

  if (operations.length === 0) {
    return {
      status: 'alreadyAligned',
      axis,
      targetSize: Math.max(1, Math.round(span.size)),
      spanStart: span.start,
      spanEnd: span.end,
      operations: [],
    };
  }

  return {
    status: 'ready',
    axis,
    targetSize: Math.max(1, Math.round(span.size)),
    spanStart: span.start,
    spanEnd: span.end,
    operations,
  };
}

/**
 * Apply non-destructive crop props while caching natural dimensions for later crop-edit recovery
 * @param {fabric.Image} img - Target image
 * @param {{cropX: number, cropY: number, width: number, height: number}} crop - Crop props
 */
export function applyNonDestructiveCrop(img, crop) {
  if (!img || !crop) {
    return;
  }
  getImageNaturalSize(img);
  img.set({
    cropX: crop.cropX,
    cropY: crop.cropY,
    width: crop.width,
    height: crop.height,
  });
  if (img.setCoords) {
    img.setCoords();
  }
}

/**
 * Compute alignment or distribution deltas for target objects
 * @param {Array.<fabric.Object>} objects - Target objects
 * @param {string} alignType - 'left'|'centerX'|'right'|'top'|'centerY'|'bottom'|'distributeH'|'distributeV'
 * @param {{width: number, height: number}} artboard - Artboard dimensions
 * @returns {Array.<{obj: fabric.Object, dx: number, dy: number}>}
 */
// eslint-disable-next-line complexity
export function computeAlignDeltas(objects, alignType, artboard) {
  if (!Array.isArray(objects) || objects.length === 0) {
    return [];
  }

  const items = objects.map((obj) => ({ obj, b: getObjectSnapBounds(obj) }));

  if (alignType === 'distributeH' || alignType === 'distributeV') {
    if (items.length < 3) {
      return [];
    }
    const isH = alignType === 'distributeH';
    const sorted = [...items].sort((a, b) => (isH ? a.b.left - b.b.left : a.b.top - b.b.top));
    const first = sorted[0].b;
    const last = sorted[sorted.length - 1].b;
    const span = isH ? last.right - first.left : last.bottom - first.top;
    const sumSizes = sorted.reduce((acc, item) => acc + (isH ? item.b.width : item.b.height), 0);
    const gap = (span - sumSizes) / (sorted.length - 1);

    let cursor = isH ? first.left : first.top;

    return sorted.map((item) => {
      const delta = cursor - (isH ? item.b.left : item.b.top);
      cursor += (isH ? item.b.width : item.b.height) + gap;

      return {
        obj: item.obj,
        dx: isH ? delta : 0,
        dy: isH ? 0 : delta,
      };
    });
  }

  const refBox =
    items.length === 1 && artboard && artboard.width > 0 && artboard.height > 0
      ? {
          left: 0,
          top: 0,
          right: artboard.width,
          bottom: artboard.height,
          centerX: artboard.width / 2,
          centerY: artboard.height / 2,
        }
      : {
          left: Math.min(...items.map((i) => i.b.left)),
          top: Math.min(...items.map((i) => i.b.top)),
          right: Math.max(...items.map((i) => i.b.right)),
          bottom: Math.max(...items.map((i) => i.b.bottom)),
        };

  refBox.centerX = (refBox.left + refBox.right) / 2;
  refBox.centerY = (refBox.top + refBox.bottom) / 2;

  return items.map(({ obj, b }) => {
    let dx = 0;
    let dy = 0;

    if (alignType === 'left') {
      dx = refBox.left - b.left;
    } else if (alignType === 'centerX') {
      dx = refBox.centerX - b.centerX;
    } else if (alignType === 'right') {
      dx = refBox.right - b.right;
    } else if (alignType === 'top') {
      dy = refBox.top - b.top;
    } else if (alignType === 'centerY') {
      dy = refBox.centerY - b.centerY;
    } else if (alignType === 'bottom') {
      dy = refBox.bottom - b.bottom;
    }

    return { obj, dx, dy };
  });
}

/**
 * Apply bounding-box top-left placement to a Fabric object regardless of originX/originY
 * @param {fabric.Object} obj - Fabric object
 * @param {number} targetLeft - Desired bounding rect left
 * @param {number} targetTop - Desired bounding rect top
 */
export function moveObjectBoundingTopLeft(obj, targetLeft, targetTop) {
  if (obj.setPositionByOrigin) {
    obj.setPositionByOrigin(new fabric.Point(targetLeft, targetTop), 'left', 'top');
  } else {
    obj.set({ left: targetLeft, top: targetTop });
  }
  if (obj.setCoords) {
    obj.setCoords();
  }
}
