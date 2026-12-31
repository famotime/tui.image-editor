import { fabric } from 'fabric';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';
import { getObjectSnapBounds } from '@/helper/snapGuideHelper';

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

/**
 * Compute stitch layout placements for an ordered list of layers
 * @param {Array.<fabric.Object>} objects - Layers to stitch
 * @param {Object} [options] - Stitch options
 *   @param {string} [options.direction='horizontal'] - 'horizontal' | 'vertical'
 *   @param {number} [options.gap=0] - Pixel gap between stitched images
 *   @param {string} [options.normalize='none'] - 'none' | 'matchFirst' | 'matchMin' | 'matchMax'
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

  const targetCrossSize = resolveNormalizedSize(
    metrics.map((m) => (isHorizontal ? m.height : m.width)),
    normalize
  );

  const scaledItems = metrics.map((m) => {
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
    };
  });

  return {
    placements,
    artboardWidth: Math.max(1, Math.round(isHorizontal ? totalMain : maxCross)),
    artboardHeight: Math.max(1, Math.round(isHorizontal ? maxCross : totalMain)),
  };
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
