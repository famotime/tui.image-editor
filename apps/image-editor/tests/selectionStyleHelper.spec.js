import { fabric } from 'fabric';
import {
  computeScaledSelectionStyle,
  getCanvasDisplayScale,
  installRefinedSelectionRenderer,
  syncCanvasSelectionScale,
} from '@/helper/selectionStyleHelper';

describe('selectionStyleHelper', () => {
  it('should compute display scale from canvas clientWidth or maxWidth fallback', () => {
    expect(getCanvasDisplayScale(null)).toBe(1);

    const canvasWithClientWidth = {
      getWidth: () => 1000,
      lowerCanvasEl: { clientWidth: 500, style: {} },
    };
    expect(getCanvasDisplayScale(canvasWithClientWidth)).toBe(0.5);

    const canvasWithMaxWidth = {
      getWidth: () => 1000,
      lowerCanvasEl: { clientWidth: 0, style: { maxWidth: '250px' } },
    };
    expect(getCanvasDisplayScale(canvasWithMaxWidth)).toBe(0.25);

    const tinyScaleCanvas = {
      getWidth: () => 10000,
      lowerCanvasEl: { clientWidth: 100, style: {} },
    };
    expect(getCanvasDisplayScale(tinyScaleCanvas)).toBe(0.1);
  });

  it('should scale selection handle and border values inversely without mutating baseStyle', () => {
    const baseStyle = {
      cornerSize: 9,
      padding: 4,
      borderScaleFactor: 1.5,
      borderDashArray: [4, 3],
      cornerColor: '#ffffff',
    };

    const scaled = computeScaledSelectionStyle(baseStyle, 0.5);

    expect(scaled).toMatchObject({
      cornerSize: 18,
      touchCornerSize: 36,
      padding: 8,
      borderScaleFactor: 3,
      borderDashArray: [8, 6],
      cornerColor: '#ffffff',
    });
    expect(baseStyle.cornerSize).toBe(9);
    expect(baseStyle.borderDashArray).toEqual([4, 3]);
  });

  it('should sync targetFindTolerance and unlocked object controls while preserving custom styles', () => {
    const canvas = new fabric.Canvas(document.createElement('canvas'), {
      width: 1000,
      height: 800,
    });
    Object.defineProperty(canvas.lowerCanvasEl, 'clientWidth', {
      value: 500,
      configurable: true,
    });

    const shapeObj = new fabric.Rect({ width: 100, height: 100 });
    const annotationObj = new fabric.Circle({ radius: 12, cornerSize: 8 });
    annotationObj._preserveSelectionStyle = true;
    const cropzoneObj = new fabric.Rect({
      type: 'cropzone',
      width: 50,
      height: 50,
      cornerSize: 10,
    });

    canvas.add(shapeObj, annotationObj, cropzoneObj);

    syncCanvasSelectionScale(canvas, {
      cornerSize: 9,
      padding: 4,
      borderScaleFactor: 1.5,
      borderDashArray: [4, 3],
      rotatingPointOffset: 24,
    });

    expect(canvas.targetFindTolerance).toBe(18);
    expect(shapeObj.cornerSize).toBe(18);
    expect(shapeObj.padding).toBe(8);
    expect(annotationObj.cornerSize).toBe(8);
    expect(cropzoneObj.cornerSize).toBe(10);
    expect(fabric.Object.prototype.controls.mtr.offsetY).toBe(-48);
  });

  it('should install refined circle control and border renderers idempotently', () => {
    installRefinedSelectionRenderer();
    const firstCircleRenderer = fabric.controlsUtils.renderCircleControl;
    const firstBordersRenderer = fabric.Object.prototype.drawBorders;

    installRefinedSelectionRenderer();
    expect(fabric.controlsUtils.renderCircleControl).toBe(firstCircleRenderer);
    expect(fabric.Object.prototype.drawBorders).toBe(firstBordersRenderer);

    const ctx = {
      save: jest.fn(),
      restore: jest.fn(),
      scale: jest.fn(),
      beginPath: jest.fn(),
      arc: jest.fn(),
      fill: jest.fn(),
      stroke: jest.fn(),
      strokeRect: jest.fn(),
      setLineDash: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
    };
    const rect = new fabric.Rect({
      width: 50,
      height: 50,
      cornerStyle: 'circle',
      cornerSize: 9,
      cornerColor: '#ffffff',
      cornerStrokeColor: 'rgba(0, 0, 0, 0.45)',
      transparentCorners: false,
    });

    fabric.controlsUtils.renderCircleControl.call({}, ctx, 10, 10, {}, rect);
    expect(ctx.fill).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();

    rect.drawBorders(ctx, {});
    expect(ctx.strokeRect).toHaveBeenCalled();
  });
});
