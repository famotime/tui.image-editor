import { fabric } from 'fabric';

const ARROW_ANGLE = (Math.PI * 5) / 6;
const attachedCanvases = new WeakSet();

/**
 * 获取路径段终点坐标
 * @param {Array} segment - SVG 路径段数组
 * @returns {{x: number, y: number}|null}
 */
export function getSegmentEndPoint(segment) {
  if (!segment || segment.length < 3) {
    return null;
  }
  const [type] = segment;
  const typeMap = {
    M: { x: segment[1], y: segment[2] },
    L: { x: segment[1], y: segment[2] },
    Q: { x: segment[3], y: segment[4] },
    C: { x: segment[5], y: segment[6] },
  };

  return typeMap[type] || null;
}

/**
 * 计算非零差值向量
 * @param {number} dx - X 轴差值
 * @param {number} dy - Y 轴差值
 * @returns {{dx: number, dy: number}|null}
 */
function nonZeroVector(dx, dy) {
  return dx !== 0 || dy !== 0 ? { dx, dy } : null;
}

/**
 * 计算贝塞尔曲线末端切线方向向量
 * @param {Array} lastSeg - 末尾路径段
 * @returns {{dx: number, dy: number}|null}
 */
function getBezierEndDirection(lastSeg) {
  const [type] = lastSeg;
  if (type === 'Q' && lastSeg.length >= 5) {
    return nonZeroVector(lastSeg[3] - lastSeg[1], lastSeg[4] - lastSeg[2]);
  }
  if (type === 'C' && lastSeg.length >= 7) {
    return nonZeroVector(lastSeg[5] - lastSeg[3], lastSeg[6] - lastSeg[4]);
  }

  return null;
}

/**
 * 回退计算路径末尾割线方向向量
 * @param {Array} pathData - 路径数据
 * @param {{x: number, y: number}} endPt - 终点坐标
 * @returns {{dx: number, dy: number}|null}
 */
function getFallbackEndDirection(pathData, endPt) {
  for (let i = pathData.length - 2; i >= 0; i -= 1) {
    const prevPt = getSegmentEndPoint(pathData[i]);
    const dir = prevPt ? nonZeroVector(endPt.x - prevPt.x, endPt.y - prevPt.y) : null;
    if (dir) {
      return dir;
    }
  }

  return null;
}

/**
 * 计算路径末尾切线方向向量
 * @param {Array} pathData - SVG 路径段数组
 * @returns {{dx: number, dy: number}|null}
 */
export function getEndDirection(pathData) {
  if (!pathData || pathData.length < 2) {
    return null;
  }
  const lastSeg = pathData[pathData.length - 1];
  const bezierDir = getBezierEndDirection(lastSeg);
  if (bezierDir) {
    return bezierDir;
  }
  const endPt = getSegmentEndPoint(lastSeg);

  return endPt ? getFallbackEndDirection(pathData, endPt) : null;
}

/**
 * 计算贝塞尔曲线起点反向切线方向向量
 * @param {Array} nextSeg - 第二个路径段
 * @param {{x: number, y: number}} startPt - 起点坐标
 * @returns {{dx: number, dy: number}|null}
 */
function getBezierStartDirection(nextSeg, startPt) {
  const [type] = nextSeg;
  const hasBezierControl =
    (type === 'Q' && nextSeg.length >= 5) || (type === 'C' && nextSeg.length >= 7);
  if (!hasBezierControl) {
    return null;
  }

  return nonZeroVector(startPt.x - nextSeg[1], startPt.y - nextSeg[2]);
}

/**
 * 回退计算路径起始首段割线反向向量
 * @param {Array} pathData - 路径数据
 * @param {{x: number, y: number}} startPt - 起点坐标
 * @returns {{dx: number, dy: number}|null}
 */
function getFallbackStartDirection(pathData, startPt) {
  for (let i = 1; i < pathData.length; i += 1) {
    const nextPt = getSegmentEndPoint(pathData[i]);
    const dir = nextPt ? nonZeroVector(startPt.x - nextPt.x, startPt.y - nextPt.y) : null;
    if (dir) {
      return dir;
    }
  }

  return null;
}

/**
 * 计算路径起始切线反向向量
 * @param {Array} pathData - SVG 路径段数组
 * @returns {{dx: number, dy: number}|null}
 */
export function getStartDirection(pathData) {
  if (!pathData || pathData.length < 2) {
    return null;
  }
  const startPt = { x: pathData[0][1], y: pathData[0][2] };
  const [, nextSeg] = pathData;

  return getBezierStartDirection(nextSeg, startPt) || getFallbackStartDirection(pathData, startPt);
}

/**
 * 将单个箭头线段追加到路径数组
 * @param {Array} targetPathData - 目标路径数组
 * @param {{x: number, y: number}} tipPt - 箭头顶点
 * @param {{dx: number, dy: number}|null} dir - 指向箭头外侧的方向向量
 * @param {number} len - 箭头翼长
 */
function pushArrowSegments(targetPathData, tipPt, dir, len) {
  if (!tipPt || !dir) {
    return;
  }
  const angle = Math.atan2(dir.dy, dir.dx);
  targetPathData.push([
    'M',
    tipPt.x + len * Math.cos(angle + ARROW_ANGLE),
    tipPt.y + len * Math.sin(angle + ARROW_ANGLE),
  ]);
  targetPathData.push(['L', tipPt.x, tipPt.y]);
  targetPathData.push([
    'L',
    tipPt.x + len * Math.cos(angle - ARROW_ANGLE),
    tipPt.y + len * Math.sin(angle - ARROW_ANGLE),
  ]);
}

/**
 * 判断箭头类型是否有效
 * @param {string} arrowType - 箭头类型
 * @returns {boolean}
 */
export function isValidArrowType(arrowType) {
  return arrowType === 'single' || arrowType === 'double';
}

/**
 * 在路径数据上生成带箭头的路径拷贝
 * @param {Array} pathData - 原始路径段
 * @param {string} arrowType - 'single' | 'double'
 * @param {number} strokeWidth - 线宽
 * @returns {Array|null} 若无需添加箭头返回 null
 */
export function buildArrowPathData(pathData, arrowType, strokeWidth) {
  if (!pathData || pathData.length < 2 || !isValidArrowType(arrowType)) {
    return null;
  }

  const len = Math.max(12, (strokeWidth || 1) * 3);
  const newPathData = [...pathData];

  if (arrowType === 'double') {
    const startPt = { x: pathData[0][1], y: pathData[0][2] };
    pushArrowSegments(newPathData, startPt, getStartDirection(pathData), len);
  }

  const endPt = getSegmentEndPoint(pathData[pathData.length - 1]);
  pushArrowSegments(newPathData, endPt, getEndDirection(pathData), len);

  return newPathData;
}

/**
 * 在 Canvas 2D 上下文中绘制单侧箭头
 * @param {CanvasRenderingContext2D} ctx - 绘图上下文
 * @param {{x: number, y: number}} tipPt - 箭头顶点
 * @param {{x: number, y: number}} fromPt - 指向顶点的来向点
 * @param {number} len - 箭头翼长
 */
function drawCanvasArrowHead(ctx, tipPt, fromPt, len) {
  const angle = Math.atan2(tipPt.y - fromPt.y, tipPt.x - fromPt.x);
  ctx.beginPath();
  ctx.moveTo(
    tipPt.x + len * Math.cos(angle + ARROW_ANGLE),
    tipPt.y + len * Math.sin(angle + ARROW_ANGLE)
  );
  ctx.lineTo(tipPt.x, tipPt.y);
  ctx.lineTo(
    tipPt.x + len * Math.cos(angle - ARROW_ANGLE),
    tipPt.y + len * Math.sin(angle - ARROW_ANGLE)
  );
  ctx.stroke();
}

/**
 * 为直线对象装饰箭头渲染能力
 * @param {fabric.Line} lineObj - 直线对象
 * @param {string} arrowType - 'single' | 'double'
 */
export function decorateLineWithArrow(lineObj, arrowType) {
  lineObj._arrowProcessed = true;
  const len = Math.max(12, (lineObj.strokeWidth || 1) * 3);
  const originalRender = lineObj._render.bind(lineObj);

  lineObj._render = function (ctx) {
    originalRender(ctx);

    const cx = (this.x1 + this.x2) / 2;
    const cy = (this.y1 + this.y2) / 2;
    const startPt = { x: this.x1 - cx, y: this.y1 - cy };
    const endPt = { x: this.x2 - cx, y: this.y2 - cy };

    ctx.save();
    ctx.strokeStyle = this.stroke;
    ctx.lineWidth = this.strokeWidth;
    ctx.lineCap = this.strokeLineCap;
    ctx.lineJoin = this.strokeLineJoin;

    drawCanvasArrowHead(ctx, endPt, startPt, len);
    if (arrowType === 'double') {
      drawCanvasArrowHead(ctx, startPt, endPt, len);
    }

    ctx.restore();
  };
}

/**
 * 为 Canvas 幂等绑定自由画笔与直线箭头渲染监听器
 * @param {fabric.Canvas} canvas - Fabric 画布实例
 * @param {Function} getArrowType - 获取当前箭头类型回调
 */
export function attachArrowListeners(canvas, getArrowType, isDrawModeActive = () => true) {
  if (!canvas || attachedCanvases.has(canvas)) {
    return;
  }
  attachedCanvases.add(canvas);

  canvas.on('path:created', (options) => {
    const originalPath = options ? options.path : null;
    if (
      !isDrawModeActive() ||
      !originalPath ||
      originalPath._isEraserPath ||
      originalPath._isMosaicPath
    ) {
      return;
    }

    const newPathData = buildArrowPathData(
      originalPath.path,
      getArrowType(),
      originalPath.strokeWidth
    );
    if (!newPathData) {
      return;
    }

    originalPath.path = newPathData;
    if (fabric.Polyline && fabric.Polyline.prototype._setPositionDimensions) {
      fabric.Polyline.prototype._setPositionDimensions.call(originalPath, {});
    }
    originalPath.set({
      stroke: canvas.freeDrawingBrush.color,
      dirty: true,
    });
    originalPath.setCoords();
    canvas.renderAll();
  });

  canvas.on('object:added', (options) => {
    const obj = options ? options.target : null;
    const arrowType = getArrowType();
    if (
      !isDrawModeActive() ||
      !obj ||
      obj.type !== 'line' ||
      obj._arrowProcessed ||
      !isValidArrowType(arrowType)
    ) {
      return;
    }

    decorateLineWithArrow(obj, arrowType);
  });
}
