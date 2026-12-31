import { fabric } from 'fabric';
import commandFactory from '@/factory/command';
import { commandNames, rejectMessages } from '@/consts';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';

function resolveGroupTargets(canvas, graphics, targetIds) {
  const objects = canvas.getObjects();
  if (Array.isArray(targetIds) && targetIds.length > 0) {
    const idSet = new Set(targetIds.map((id) => String(id)));

    return objects.filter((obj) => idSet.has(String(obj.id || obj.__fe_id)));
  }

  const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
  if (active && active.type === 'activeSelection' && active.getObjects) {
    return active.getObjects().filter(isManageableLayerObject);
  }
  if (active && isManageableLayerObject(active)) {
    return [active];
  }

  return [];
}

function executeGroup(graphics, payload, undoData, isRedo) {
  const canvas = graphics.getCanvas();
  const targets =
    isRedo && Array.isArray(undoData.items) && undoData.items.length >= 2
      ? undoData.items.map(({ obj }) => obj).filter((obj) => canvas.contains(obj))
      : resolveGroupTargets(canvas, graphics, payload.targetIds);
  if (targets.length < 2) {
    return Promise.reject(rejectMessages.invalidParameters);
  }

  if (canvas.discardActiveObject) {
    canvas.discardActiveObject();
  }

  const indices = targets.map((obj) => canvas.getObjects().indexOf(obj));
  const insertIndex = Math.max(0, Math.min(...indices));
  undoData.items = targets.map((obj, idx) => ({ obj, index: indices[idx] }));

  targets.forEach((obj) => canvas.remove(obj));
  const group = new fabric.Group(targets, {
    selectable: true,
    evented: true,
  });
  group.layerName = payload.layerName || (undoData.group && undoData.group.layerName) || 'Group';
  undoData.group = group;

  canvas.add(group);
  canvas.moveTo(group, insertIndex);
  graphics._addFabricObject(group);
  graphics.createObjectProperties(group);
  canvas.setActiveObject(group);
  canvas.renderAll();

  return Promise.resolve(graphics.createObjectProperties(group));
}

function executeUngroup(graphics, payload, undoData, isRedo) {
  const canvas = graphics.getCanvas();
  const group =
    (isRedo && undoData.group && canvas.contains(undoData.group) ? undoData.group : null) ||
    (payload.targetId ? graphics.getObject(payload.targetId) : canvas.getActiveObject());

  if (!group || group.type !== 'group' || !group.getObjects) {
    return Promise.reject(rejectMessages.invalidParameters);
  }

  const groupIndex = Math.max(0, canvas.getObjects().indexOf(group));
  const items = group.getObjects().slice();
  undoData.group = group;
  undoData.groupIndex = groupIndex;
  undoData.items = items;

  if (group.toActiveSelection) {
    canvas.setActiveObject(group);
    group.toActiveSelection();
    canvas.discardActiveObject();
  } else {
    canvas.remove(group);
    items.forEach((item, offset) => {
      canvas.add(item);
      canvas.moveTo(item, groupIndex + offset);
    });
  }

  items.forEach((item) => {
    graphics._addFabricObject(item);
    graphics.createObjectProperties(item);
  });
  canvas.renderAll();

  return Promise.resolve(items);
}

const command = {
  name: commandNames.GROUP_LAYERS,

  /**
   * Group or ungroup layers with Undo/Redo support
   * @param {Graphics} graphics - Graphics instance
   * @param {string} actionType - 'group' | 'ungroup'
   * @param {Object} [payload] - { targetIds, targetId, layerName }
   * @returns {Promise}
   */
  execute(graphics, actionType, payload = {}) {
    if (!graphics || !graphics.getCanvas()) {
      return Promise.reject(rejectMessages.invalidParameters);
    }
    if (!this.isRedo || !this.undoData) {
      this.undoData = { actionType };
    } else {
      this.undoData.actionType = actionType;
    }

    if (actionType === 'group') {
      return executeGroup(graphics, payload, this.undoData, Boolean(this.isRedo));
    }
    if (actionType === 'ungroup') {
      return executeUngroup(graphics, payload, this.undoData, Boolean(this.isRedo));
    }

    return Promise.reject(rejectMessages.invalidParameters);
  },

  /**
   * Undo group/ungroup
   * @param {Graphics} graphics - Graphics instance
   * @returns {Promise}
   */
  // eslint-disable-next-line complexity
  undo(graphics) {
    if (!graphics || !this.undoData) {
      return Promise.resolve();
    }
    const canvas = graphics.getCanvas();
    const { actionType, group, items, groupIndex } = this.undoData;

    if (canvas.discardActiveObject) {
      canvas.discardActiveObject();
    }

    if (actionType === 'group' && group) {
      if (group.toActiveSelection) {
        canvas.setActiveObject(group);
        group.toActiveSelection();
        canvas.discardActiveObject();
      } else {
        canvas.remove(group);
        items.forEach(({ obj }) => canvas.add(obj));
      }
      items.forEach(({ obj, index }) => {
        canvas.moveTo(obj, index);
        graphics._addFabricObject(obj);
      });
      canvas.renderAll();
    } else if (actionType === 'ungroup' && group && items) {
      items.forEach((item) => canvas.remove(item));
      const restored = new fabric.Group(items, {
        selectable: true,
        evented: true,
      });
      restored.layerName = group.layerName || 'Group';
      this.undoData.group = restored;
      canvas.add(restored);
      canvas.moveTo(restored, groupIndex || 0);
      graphics._addFabricObject(restored);
      graphics.createObjectProperties(restored);
      canvas.setActiveObject(restored);
      canvas.renderAll();
    }

    return Promise.resolve();
  },
};

commandFactory.register(command);

export default command;
