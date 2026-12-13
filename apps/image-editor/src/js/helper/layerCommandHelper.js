/**
 * Resolve target object or background image for layer commands
 * @param {Graphics} graphics - Graphics instance
 * @param {number|string} objectId - Object id or 'background'
 * @param {boolean} [allowBackground=true] - Whether 'background' can be resolved
 * @returns {fabric.Object|null}
 */
export function findLayerTarget(graphics, objectId, allowBackground = true) {
  if (!graphics) {
    return null;
  }
  if (allowBackground && objectId === 'background') {
    return graphics.getCanvasImage();
  }

  const canvas = graphics.getCanvas();

  return (
    graphics.getObject(objectId) ||
    graphics.getObject(Number(objectId)) ||
    (canvas &&
      canvas.getObjects().find((item) => String(item.id || item.__fe_id) === String(objectId))) ||
    null
  );
}
