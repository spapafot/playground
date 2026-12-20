import { describe, expect, it } from 'vitest';

import { clampPosition, moveBy, resizeBy, settleLayout } from './widget-layout';

describe('widget layout', () => {
  it('should keep a moved widget inside the 24 columns and below the top', () => {
    const position = { x: 20, y: 0, width: 4, height: 2 };

    expect(moveBy(position, 3, -1)).toEqual({ x: 20, y: 0, width: 4, height: 2 });
    expect(moveBy(position, -5, 2)).toEqual({ x: 15, y: 2, width: 4, height: 2 });
  });

  it('should keep a resized widget at least one cell and within the grid edge', () => {
    const position = { x: 18, y: 0, width: 4, height: 2 };

    expect(resizeBy(position, 10, -5)).toEqual({ x: 18, y: 0, width: 6, height: 1 });
  });

  it('should round fractions and keep the width within the grid', () => {
    expect(clampPosition({ x: -1.4, y: 2.6, width: 30, height: 0 })).toEqual({
      x: 0,
      y: 3,
      width: 24,
      height: 1,
    });
  });

  it('should push the widgets a moved widget covers below it, and the ones below those', () => {
    // Arrange: b sits under a, c under b; a grows over b
    const positions = [
      { x: 0, y: 0, width: 12, height: 9 },
      { x: 0, y: 6, width: 12, height: 6 },
      { x: 0, y: 12, width: 24, height: 3 },
      { x: 12, y: 0, width: 12, height: 6 },
    ];

    // Act
    const settled = settleLayout(positions, 0);

    // Assert
    expect(settled.map(({ y }) => y)).toEqual([0, 9, 15, 0]);
  });
});
