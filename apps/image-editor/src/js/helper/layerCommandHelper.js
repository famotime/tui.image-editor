/**
 * Resolve all target objects for a single layer id, 'background', or strokeGroup layerGroupId
 * @param {Graphics} graphics - Graphics instance
 * @param {number|string} objectId - Object id, layerGroupId, or 'background'
 * @param {boolean} [allowBackground=true] - Whether 'background' can be resolved
 * @returns {Array.<fabric.Object>}
 */
export function findLayerTargets(graphics, objectId, allowBackground = true) {
  if (!graphics || objectId === null || typeof objectId === 'undefined') {
    return [];
  }
  if (allowBackground && objectId === 'background') {
    const bg = graphics.getCanvasImage();

    return bg ? [bg] : [];
  }

  const canvas = graphics.getCanvas();
  const single =
    graphics.getObject(objectId) ||
    graphics.getObject(Number(objectId)) ||
    (canvas &&
      canvas.getObjects().find((item) => String(item.id || item.__fe_id) === String(objectId))) ||
    null;

  if (single) {
    return [single];
  }

  if (canvas && canvas.getObjects) {
    const groupObjs = canvas
      .getObjects()
      .filter(
        (item) => item && item.layerGroupId && String(item.layerGroupId) === String(objectId)
      );
    if (groupObjs.length > 0) {
      return groupObjs;
    }
  }

  return [];
}

/**
 * Resolve target object or background image for layer commands
 * @param {Graphics} graphics - Graphics instance
 * @param {number|string} objectId - Object id or 'background'
 * @param {boolean} [allowBackground=true] - Whether 'background' can be resolved
 * @returns {fabric.Object|null}
 */
export function findLayerTarget(graphics, objectId, allowBackground = true) {
  const targets = findLayerTargets(graphics, objectId, allowBackground);

  return targets.length > 0 ? targets[0] : null;
}
