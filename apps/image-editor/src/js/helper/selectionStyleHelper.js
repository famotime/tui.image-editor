import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import { clamp } from '@/basicUtil';

const DEFAULT_SCREEN_TOLERANCE = 9;
const DEFAULT_CORNER_SIZE = 9;
const DEFAULT_ROTATING_OFFSET = 24;

let isRendererInstalled = false;

/**
 * 将数值四舍五入到指定小数位
 * @param {number} value - 原始值
 * @param {number} precision - 小数位数倍率（如 10、100）
 * @returns {number}
 */
function roundTo(value, precision = 10) {
  return Math.round(value * precision) / precision;
}

/**
 * 从画布 DOM 元素提取展示宽度
 * @param {fabric.Canvas} canvas - Fabric 画布实例
 * @returns {number}
 */
function getCanvasDisplayWidth(canvas) {
  const el =
    canvas.lowerCanvasEl || (typeof canvas.getElement === 'function' ? canvas.getElement() : null);
  if (!el) {
    return 0;
  }
  if (el.clientWidth > 0) {
    return el.clientWidth;
  }

  const parsed = el.style && el.style.maxWidth ? parseFloat(el.style.maxWidth) : 0;

  return !isNaN(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * 计算画布当前在屏幕上的 CSS 显示缩放比（cssWidth / backstoreWidth）
 * @param {fabric.Canvas|null} canvas - Fabric 画布实例
 * @returns {number}
 */
export function getCanvasDisplayScale(canvas) {
  if (!canvas) {
    return 1;
  }

  const canvasWidth = typeof canvas.getWidth === 'function' ? canvas.getWidth() : canvas.width;
  const displayWidth = canvasWidth > 0 ? getCanvasDisplayWidth(canvas) : 0;
  if (!displayWidth) {
    return 1;
  }

  return clamp(displayWidth / canvasWidth, 0.1, 10);
}

/**
 * 根据显示缩放比换算适配屏幕视觉尺寸的选区样式
 * @param {Object} baseStyle - 基准选区样式
 * @param {number} [displayScale=1] - 画布显示缩放比
 * @returns {Object}
 */
export function computeScaledSelectionStyle(baseStyle = {}, displayScale = 1) {
  const scale = displayScale > 0 ? displayScale : 1;
  const scaled = extend({}, baseStyle);
  const baseCornerSize =
    typeof baseStyle.cornerSize === 'number' ? baseStyle.cornerSize : DEFAULT_CORNER_SIZE;

  scaled.cornerSize = clamp(roundTo(baseCornerSize / scale, 10), 5, 40);
  scaled.touchCornerSize = clamp(Math.round(Math.max(baseCornerSize, 18) / scale), 12, 60);

  if (typeof baseStyle.padding === 'number') {
    scaled.padding = clamp(roundTo(baseStyle.padding / scale, 10), 0, 20);
  }

  if (typeof baseStyle.borderScaleFactor === 'number') {
    scaled.borderScaleFactor = clamp(roundTo(baseStyle.borderScaleFactor / scale, 100), 1, 6);
  }

  if (Array.isArray(baseStyle.borderDashArray)) {
    scaled.borderDashArray = baseStyle.borderDashArray.map((seg) =>
      Math.max(1, roundTo(seg / scale, 10))
    );
  }

  return scaled;
}

/**
 * 获取适配指定画布当前显示比例的选区样式
 * @param {fabric.Canvas|null} canvas - Fabric 画布实例
 * @param {Object} baseStyle - 基准选区样式
 * @returns {Object}
 */
export function getScaledSelectionStyle(canvas, baseStyle = {}) {
  return computeScaledSelectionStyle(baseStyle, getCanvasDisplayScale(canvas));
}

/**
 * 提取同步到画布对象的比例缩放字段
 * @param {Object} scaledStyle - 已按比例换算的选区样式
 * @returns {Object}
 */
function pickSyncableStyleProps(scaledStyle) {
  const props = {
    cornerSize: scaledStyle.cornerSize,
    touchCornerSize: scaledStyle.touchCornerSize,
  };

  if (typeof scaledStyle.padding === 'number') {
    props.padding = scaledStyle.padding;
  }
  if (typeof scaledStyle.borderScaleFactor === 'number') {
    props.borderScaleFactor = scaledStyle.borderScaleFactor;
  }
  if (Array.isArray(scaledStyle.borderDashArray)) {
    props.borderDashArray = scaledStyle.borderDashArray;
  }

  return props;
}

/**
 * 同步旋转控制点偏移距离
 * @param {Object} baseStyle - 基准选区样式
 * @param {number} displayScale - 显示缩放比
 */
function syncRotatingControlOffset(baseStyle, displayScale) {
  const controls = fabric.Object && fabric.Object.prototype && fabric.Object.prototype.controls;
  if (!controls || !controls.mtr) {
    return;
  }
  const rotatingOffset =
    typeof baseStyle.rotatingPointOffset === 'number'
      ? baseStyle.rotatingPointOffset
      : DEFAULT_ROTATING_OFFSET;
  controls.mtr.offsetY = -clamp(Math.round(rotatingOffset / displayScale), 14, 60);
}

/**
 * 更新单个画布对象的选区样式比例
 * @param {fabric.Object} obj - 画布对象
 * @param {Object} syncProps - 同步属性
 */
function applyStylePropsToObject(obj, syncProps) {
  obj.set(syncProps);
  if (typeof obj.setCoords === 'function') {
    obj.setCoords();
  }
}

/**
 * 同步画布的命中容差、旋转手柄间距及现有对象的手柄比例
 * @param {fabric.Canvas|null} canvas - Fabric 画布实例
 * @param {Object} baseStyle - 基准选区样式
 */
export function syncCanvasSelectionScale(canvas, baseStyle = {}) {
  if (!canvas) {
    return;
  }

  const displayScale = getCanvasDisplayScale(canvas);
  canvas.targetFindTolerance = clamp(Math.round(DEFAULT_SCREEN_TOLERANCE / displayScale), 8, 30);
  syncRotatingControlOffset(baseStyle, displayScale);

  const syncProps = pickSyncableStyleProps(computeScaledSelectionStyle(baseStyle, displayScale));

  if (typeof canvas.forEachObject === 'function') {
    canvas.forEachObject((obj) => {
      if (obj._preserveSelectionStyle || obj.type === 'cropzone' || obj.type === 'resizezone') {
        return;
      }
      applyStylePropsToObject(obj, syncProps);
    });
  }

  const activeObject = typeof canvas.getActiveObject === 'function' && canvas.getActiveObject();
  if (activeObject && activeObject.type === 'activeSelection') {
    applyStylePropsToObject(activeObject, syncProps);
  }
}

/**
 * 计算椭圆手柄绘制中心与半径尺寸
 * @param {number} left - X 坐标
 * @param {number} top - Y 坐标
 * @param {number} xSize - 横向尺寸
 * @param {number} ySize - 纵向尺寸
 * @param {CanvasRenderingContext2D} ctx - 绘图上下文
 * @returns {{x: number, y: number, size: number}}
 */
function resolveCircleControlGeometry(left, top, xSize, ySize, ctx) {
  if (xSize > ySize) {
    ctx.scale(1.0, ySize / xSize);

    return { x: left, y: (top * xSize) / ySize, size: xSize };
  }
  if (ySize > xSize) {
    ctx.scale(xSize / ySize, 1.0);

    return { x: (left * ySize) / xSize, y: top, size: ySize };
  }

  return { x: left, y: top, size: xSize };
}

/**
 * 安装圆形手柄精致渲染器
 */
function installCircleControlRenderer() {
  if (!fabric.controlsUtils || typeof fabric.controlsUtils.renderCircleControl !== 'function') {
    return;
  }

  fabric.controlsUtils.renderCircleControl = function renderCircleControl(
    ctx,
    left,
    top,
    styleOverride,
    fabricObject
  ) {
    const override = styleOverride || {};
    const xSize = this.sizeX || override.cornerSize || fabricObject.cornerSize;
    const ySize = this.sizeY || override.cornerSize || fabricObject.cornerSize;
    const transparentCorners =
      typeof override.transparentCorners !== 'undefined'
        ? override.transparentCorners
        : fabricObject.transparentCorners;
    const methodName = transparentCorners ? 'stroke' : 'fill';
    const strokeColor = override.cornerStrokeColor || fabricObject.cornerStrokeColor;
    const displayScale = getCanvasDisplayScale(fabricObject && fabricObject.canvas);

    ctx.save();
    ctx.fillStyle = override.cornerColor || fabricObject.cornerColor;
    ctx.strokeStyle = strokeColor;

    const geom = resolveCircleControlGeometry(left, top, xSize, ySize, ctx);

    if (!transparentCorners) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = clamp(3 / displayScale, 1.5, 8);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = clamp(1 / displayScale, 0.5, 3);
    }

    ctx.lineWidth = clamp(1.25 / displayScale, 1, 3.5);
    ctx.beginPath();
    ctx.arc(geom.x, geom.y, geom.size / 2, 0, 2 * Math.PI, false);
    ctx[methodName]();

    if (!transparentCorners && strokeColor) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.stroke();
    }
    ctx.restore();
  };
}

/**
 * 安装高对比选框渲染器
 */
function installBorderRenderer() {
  const proto = fabric.Object && fabric.Object.prototype;
  if (!proto || !proto.drawBorders) {
    return;
  }

  const origDrawBorders = proto.drawBorders;

  proto.drawBorders = function drawBorders(ctx, styleOverride) {
    if (this.type === 'cropzone' || this.type === 'resizezone') {
      return origDrawBorders.call(this, ctx, styleOverride);
    }

    const displayScale = getCanvasDisplayScale(this.canvas);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = clamp(2 / displayScale, 1, 5);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    const result = origDrawBorders.call(this, ctx, styleOverride);
    ctx.restore();

    return result;
  };
}

/**
 * 安装精致圆形手柄与高对比选框渲染增强（幂等）
 */
export function installRefinedSelectionRenderer() {
  if (isRendererInstalled) {
    return;
  }
  isRendererInstalled = true;

  installCircleControlRenderer();
  installBorderRenderer();
}
