import extend from 'tui-code-snippet/object/extend';
import { isShape } from '@/util';
import { componentNames as components, eventNames as events } from '@/consts';

const CLONE_DRAG_THRESHOLD = 3;

/**
 * 判断事件是否按下复制修饰键（仅 Ctrl/Cmd 触发，与 Alt 临时关闭磁吸彻底分离）
 * @param {MouseEvent|null} event - 鼠标事件
 * @returns {boolean}
 */
function hasCopyModifierKey(event) {
  return Boolean(event && (event.ctrlKey || event.metaKey));
}

/**
 * 创建拖拽交互状态对象并记录初始坐标
 * @param {fabric.Object} target - 目标对象
 * @param {MouseEvent|null} event - 鼠标事件
 * @param {{x: number, y: number}} pointer - 起始指针坐标
 * @returns {Object} dragState
 */
export function createDragState(target, event, pointer) {
  target.lastLeft = target.left;
  target.lastTop = target.top;
  if (target.relatedObj) {
    target.relatedObj.lastLeft = target.relatedObj.left;
    target.relatedObj.lastTop = target.relatedObj.top;
  }

  return {
    startX: pointer.x,
    startY: pointer.y,
    startLeft: target.left,
    startTop: target.top,
    target,
    isCopyCandidate: hasCopyModifierKey(event),
    isCloned: false,
    clonedObjects: null,
    activeClone: null,
  };
}

/**
 * 同步关联对象（如标注引线与标签）的位移
 * @param {fabric.Object} target - 拖拽对象
 * @param {Object|null} dragState - 拖拽状态
 */
export function syncRelatedObject(target, dragState) {
  const activeTarget = dragState && dragState.isCloned ? dragState.activeClone : target;
  if (!activeTarget || !activeTarget.relatedObj) {
    return;
  }

  const { relatedObj: related } = activeTarget;
  const hasLastPos =
    typeof activeTarget.lastLeft === 'number' && typeof activeTarget.lastTop === 'number';
  if (hasLastPos) {
    const dx = activeTarget.left - activeTarget.lastLeft;
    const dy = activeTarget.top - activeTarget.lastTop;
    related.set({ left: related.left + dx, top: related.top + dy });
    related.setCoords();
  }
  activeTarget.lastLeft = activeTarget.left;
  activeTarget.lastTop = activeTarget.top;
}

/**
 * 重连克隆对象集合之间的 relatedObj 双向/单向引用
 * @param {Array.<fabric.Object>} sourceObjects - 原始对象列表
 * @param {Array.<fabric.Object>} clonedObjects - 克隆对象列表
 */
export function relinkRelatedObjects(sourceObjects, clonedObjects) {
  sourceObjects.forEach((orig, idx) => {
    if (!orig.relatedObj) {
      return;
    }
    const relIdx = sourceObjects.indexOf(orig.relatedObj);
    if (relIdx !== -1 && clonedObjects[idx] && clonedObjects[relIdx]) {
      clonedObjects[idx].relatedObj = clonedObjects[relIdx];
    }
  });
}

/**
 * 计算拖拽距离以决定是否触发克隆
 * @param {fabric.Canvas} canvas - Fabric 画布
 * @param {fabric.Object} target - 拖拽对象
 * @param {MouseEvent|null} event - 鼠标事件
 * @param {Object} dragState - 拖拽状态
 * @returns {boolean}
 */
function getPointerDistance(canvas, event, dragState) {
  if (!event || typeof event.clientX !== 'number') {
    return 0;
  }
  const pointer = canvas.getPointer(event);
  if (!pointer || isNaN(pointer.x) || isNaN(pointer.y)) {
    return 0;
  }

  return Math.hypot(pointer.x - dragState.startX, pointer.y - dragState.startY);
}

/**
 * 计算拖拽距离以决定是否触发克隆
 * @param {fabric.Canvas} canvas - Fabric 画布
 * @param {fabric.Object} target - 拖拽对象
 * @param {MouseEvent|null} event - 鼠标事件
 * @param {Object} dragState - 拖拽状态
 * @returns {boolean}
 */
function shouldTriggerDragClone(canvas, target, event, dragState) {
  const isCopyKey = hasCopyModifierKey(event) || dragState.isCopyCandidate;
  if (!isCopyKey || dragState.isCloned) {
    return false;
  }

  const pointerDist = getPointerDistance(canvas, event, dragState);
  const moveDist = Math.hypot(target.left - dragState.startLeft, target.top - dragState.startTop);

  return Math.max(pointerDist, moveDist) >= CLONE_DRAG_THRESHOLD;
}

/**
 * 约束 Shift 拖拽沿单轴移动
 * @param {fabric.Object} active - 当前移动对象
 * @param {Object} dragState - 拖拽状态
 */
function applyAxisLock(active, dragState) {
  if (!active) {
    return;
  }
  const dx = active.left - dragState.startLeft;
  const dy = active.top - dragState.startTop;

  if (Math.abs(dx) >= Math.abs(dy)) {
    active.set('top', dragState.startTop);
  } else {
    active.set('left', dragState.startLeft);
  }
  active.setCoords();
}

/**
 * 将原对象及关联对象复位至拖拽起点
 * @param {fabric.Object} target - 原对象
 * @param {Object} dragState - 拖拽状态
 */
function restoreOriginalPosition(target, dragState) {
  target.set({ left: dragState.startLeft, top: dragState.startTop });
  target.setCoords();

  if (target.relatedObj) {
    target.relatedObj.set({
      left: target.relatedObj.lastLeft,
      top: target.relatedObj.lastTop,
    });
    target.relatedObj.setCoords();
  }
}

/**
 * 在拖拽后激活克隆对象并绑定当前变换目标
 * @param {Graphics} graphics - Graphics 实例
 * @param {Object} dragState - 拖拽状态
 * @param {fabric.Object} activeClone - 克隆选区或对象
 * @param {Array.<fabric.Object>} clonedObjects - 克隆出的扁平对象列表
 */
function activateClonedTarget(graphics, dragState, activeClone, clonedObjects) {
  const canvas = graphics.getCanvas();
  dragState.activeClone = activeClone;
  dragState.clonedObjects = clonedObjects;

  if (canvas._currentTransform) {
    canvas._currentTransform.target = activeClone;
  }
  graphics.setActiveObject(activeClone);
  canvas.renderAll();
}

/**
 * 克隆选区组对象
 * @param {Graphics} graphics - Graphics 实例
 * @param {fabric.ActiveSelection} target - 选区对象
 * @param {Object} dragState - 拖拽状态
 * @param {number} currentLeft - 当前 left
 * @param {number} currentTop - 当前 top
 */
function cloneSelectionGroup(graphics, target, dragState, currentLeft, currentTop) {
  const originalItems = target.getObjects();
  const shapeComp = graphics.getComponent(components.SHAPE);

  target.clone((clonedSel) => {
    const clonedItems = clonedSel.getObjects();
    clonedItems.forEach((clonedItem, index) => {
      if (isShape(clonedItem)) {
        shapeComp.processForCopiedObject(clonedItem, originalItems[index]);
      } else if (clonedItem.type === 'icon') {
        clonedItem.set({ perPixelTargetFind: true });
      }
      graphics.add(clonedItem);
    });

    relinkRelatedObjects(originalItems, clonedItems);
    clonedSel.set({ left: currentLeft, top: currentTop });
    clonedSel.setCoords();
    activateClonedTarget(graphics, dragState, clonedSel, clonedItems);
  });
}

/**
 * 克隆单个对象及其关联对象
 * @param {Graphics} graphics - Graphics 实例
 * @param {fabric.Object} target - 目标对象
 * @param {Object} dragState - 拖拽状态
 * @param {number} currentLeft - 当前 left
 * @param {number} currentTop - 当前 top
 */
function cloneSingleTarget(graphics, target, dragState, currentLeft, currentTop) {
  const shapeComp = graphics.getComponent(components.SHAPE);

  target.clone((cloned) => {
    if (isShape(cloned)) {
      shapeComp.processForCopiedObject(cloned, target);
    } else if (cloned.type === 'icon') {
      cloned.set({ perPixelTargetFind: true });
    }

    cloned.set(extend({ left: currentLeft, top: currentTop }, graphics.getScaledSelectionStyle()));
    graphics.add(cloned);
    const clonedList = [cloned];

    if (target.relatedObj) {
      target.relatedObj.clone((clonedRelated) => {
        const relatedDx = target.relatedObj.left - dragState.startLeft;
        const relatedDy = target.relatedObj.top - dragState.startTop;
        clonedRelated.set({ left: currentLeft + relatedDx, top: currentTop + relatedDy });

        graphics.add(clonedRelated);
        cloned.relatedObj = clonedRelated;
        clonedRelated.relatedObj = cloned;
        clonedList.push(clonedRelated);
      });
    }

    activateClonedTarget(graphics, dragState, cloned, clonedList);
  });
}

/**
 * 执行拖拽克隆
 * @param {Graphics} graphics - Graphics 实例
 * @param {fabric.Object} target - 被拖拽对象
 * @param {Object} dragState - 拖拽状态
 */
export function startDragClone(graphics, target, dragState) {
  dragState.isCloned = true;
  const currentLeft = target.left;
  const currentTop = target.top;

  restoreOriginalPosition(target, dragState);

  if (target.type === 'activeSelection') {
    cloneSelectionGroup(graphics, target, dragState, currentLeft, currentTop);
  } else {
    cloneSingleTarget(graphics, target, dragState, currentLeft, currentTop);
  }
}

/**
 * 处理移动过程中的复制拖拽与轴线约束
 * @param {Graphics} graphics - Graphics 实例
 * @param {fabric.Object} target - 移动对象
 * @param {MouseEvent|null} event - 鼠标事件
 * @param {Object} dragState - 拖拽状态
 */
export function handleDragInteraction(graphics, target, event, dragState) {
  if (shouldTriggerDragClone(graphics.getCanvas(), target, event, dragState)) {
    startDragClone(graphics, target, dragState);
  }

  if (event && event.shiftKey) {
    const active = dragState.isCloned ? dragState.activeClone : target;
    applyAxisLock(active, dragState);
  }
}

/**
 * 派发拖拽克隆产生的新增对象事件
 * @param {Graphics} graphics - Graphics 实例
 * @param {Object|null} dragState - 拖拽状态
 * @returns {boolean} 若存在已克隆对象并完成派发返回 true
 */
export function flushClonedObjects(graphics, dragState) {
  if (!dragState || !dragState.isCloned) {
    return false;
  }
  const clonedObjects = dragState.clonedObjects || [];
  clonedObjects.forEach((obj) => {
    const objectProperties = graphics.createObjectProperties(obj);
    graphics.fire(events.ADD_OBJECT, objectProperties);
  });

  return true;
}
