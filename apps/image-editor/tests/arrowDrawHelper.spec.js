import {
  buildArrowPathData,
  decorateLineWithArrow,
  getEndDirection,
  getSegmentEndPoint,
  getStartDirection,
} from '@/helper/arrowDrawHelper';

describe('arrowDrawHelper', () => {
  it('extracts endpoints and tangent directions for line and quadratic paths', () => {
    const linePath = [
      ['M', 0, 0],
      ['L', 50, 0],
    ];
    expect(getSegmentEndPoint(linePath[1])).toEqual({ x: 50, y: 0 });
    expect(getEndDirection(linePath)).toEqual({ dx: 50, dy: 0 });
    expect(getStartDirection(linePath)).toEqual({ dx: -50, dy: 0 });

    const quadPath = [
      ['M', 0, 0],
      ['Q', 25, 40, 50, 0],
    ];
    expect(getSegmentEndPoint(quadPath[1])).toEqual({ x: 50, y: 0 });
    expect(getEndDirection(quadPath)).toEqual({ dx: 25, dy: -40 });
    expect(getStartDirection(quadPath)).toEqual({ dx: -25, dy: -40 });
  });

  it('builds arrow path data for single and double arrows and ignores none', () => {
    const pathData = [
      ['M', 0, 0],
      ['L', 100, 0],
    ];

    expect(buildArrowPathData(pathData, 'none', 4)).toBeNull();
    expect(buildArrowPathData(pathData, 'single', 4)).toHaveLength(5);
    expect(buildArrowPathData(pathData, 'double', 4)).toHaveLength(8);
  });

  it('decorates fabric line render for double arrow mode', () => {
    const baseRender = jest.fn();
    const lineObj = {
      x1: 0,
      y1: 0,
      x2: 80,
      y2: 0,
      stroke: '#000',
      strokeWidth: 4,
      strokeLineCap: 'round',
      strokeLineJoin: 'round',
      _render: baseRender,
    };

    decorateLineWithArrow(lineObj, 'double');

    const ctx = {
      save: jest.fn(),
      restore: jest.fn(),
      beginPath: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      stroke: jest.fn(),
    };
    lineObj._render(ctx);

    expect(baseRender).toHaveBeenCalledWith(ctx);
    expect(ctx.stroke).toHaveBeenCalledTimes(2);
  });
});
