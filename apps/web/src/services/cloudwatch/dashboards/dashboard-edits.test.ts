import { describe, expect, it } from 'vitest';

import { duplicateWidget, placeWidget, removeWidget } from './dashboard-edits';

const textWidget = {
  type: 'text',
  x: 0,
  y: 0,
  width: 12,
  height: 3,
  properties: { markdown: 'a' },
};
const explorerWidget = { type: 'explorer', x: 12, y: 0, width: 12, height: 6, extra: true };

describe('dashboard edits', () => {
  it('should move a widget and push the one it lands on, keeping every other field', () => {
    // Act
    const widgets = placeWidget([textWidget, explorerWidget], 0, {
      x: 12,
      y: 0,
      width: 12,
      height: 3,
    });

    // Assert
    expect(widgets).toEqual([
      { ...textWidget, x: 12 },
      { ...explorerWidget, y: 3 },
    ]);
  });

  it('should give flowing widgets a position once a widget moves', () => {
    const flowing = { type: 'text', width: 6, height: 2, properties: {} };

    const widgets = placeWidget([textWidget, flowing], 0, { x: 0, y: 1, width: 12, height: 3 });

    expect(widgets[1]).toEqual({ ...flowing, x: 0, y: 4 });
  });

  it('should copy a widget below every other widget', () => {
    const widgets = duplicateWidget([textWidget, explorerWidget], 0);

    expect(widgets[2]).toEqual({ ...textWidget, y: 6 });
    expect(widgets[2]).not.toBe(textWidget);
  });

  it('should remove only the chosen widget', () => {
    expect(removeWidget([textWidget, explorerWidget], 0)).toEqual([explorerWidget]);
  });
});
