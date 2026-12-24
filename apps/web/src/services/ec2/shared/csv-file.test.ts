import { describe, expect, it } from 'vitest';

import { toCsvFile, toCsvText } from './csv-file';

describe('toCsvText', () => {
  it.each([
    ['=1+1', "'=1+1"],
    ['+30 210', "'+30 210"],
    ['-web', "'-web"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['web = front', 'web = front'],
    ['-', '-'],
    ['', '-'],
    [null, '-'],
  ])('should write %j as %s', (text, cell) => {
    expect(toCsvText(text)).toBe(cell);
  });
});

describe('toCsvFile', () => {
  it('should start with the byte order mark and quote where CSV needs it', () => {
    expect(toCsvFile(['Name', 'Description'], [['γραφείο', 'a, "b"']])).toBe(
      '\ufeffName,Description\r\nγραφείο,"a, ""b"""',
    );
  });
});
