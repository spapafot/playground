import { describe, expect, it } from 'vitest';

import { type DiffRow, diffLines } from './line-diff';

/** Rows as "number text" of each side, with "!" for a changed line. */
function show(rows: readonly DiffRow[]): Array<[string | null, string | null]> {
  const side = (line: DiffRow['before']) =>
    line && `${line.isChanged ? '!' : ''}${line.number} ${line.text}`;
  return rows.map(({ before, after }) => [side(before), side(after)]);
}

describe('diffLines', () => {
  it('should put a changed line beside its new text', () => {
    expect(show(diffLines('{\n"size": 1\n}', '{\n"size": 2\n}'))).toEqual([
      ['1 {', '1 {'],
      ['!2 "size": 1', '!2 "size": 2'],
      ['3 }', '3 }'],
    ]);
  });

  it('should keep equal lines beside each other after an added and a removed one', () => {
    expect(show(diffLines('a\nb\nc\nd', 'a\nx\nb\nd'))).toEqual([
      ['1 a', '1 a'],
      [null, '!2 x'],
      ['2 b', '3 b'],
      ['!3 c', null],
      ['4 d', '4 d'],
    ]);
  });

  it('should leave one side empty for a new and for a removed resource', () => {
    expect(show(diffLines('', 'a\nb'))).toEqual([
      [null, '!1 a'],
      [null, '!2 b'],
    ]);
    expect(show(diffLines('a', ''))).toEqual([['!1 a', null]]);
    expect(diffLines('', '')).toEqual([]);
  });

  it('should show two very long texts without a comparison', () => {
    const text = Array.from({ length: 2001 }, () => 'same').join('\n');
    const rows = diffLines(text, text);

    expect(rows).toHaveLength(2001);
    expect(rows[0]?.before?.isChanged).toBe(true);
  });
});
