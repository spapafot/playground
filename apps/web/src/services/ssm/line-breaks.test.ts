import { describe, expect, it } from 'vitest';

import { toTextareaValue, withLineBreaksOf } from './line-breaks';

const WINDOWS_TEXT = 'a=1\r\nb=2\r\n';

describe('withLineBreaksOf', () => {
  it('should put the Windows line breaks back that a text area took out', () => {
    expect(withLineBreaksOf(WINDOWS_TEXT, 'a=1\nb=2\nc=3\n')).toBe('a=1\r\nb=2\r\nc=3\r\n');
  });

  it.each([WINDOWS_TEXT, 'mixed\r\nline\nbreaks\r'])(
    'should answer the stored text %j for an edit that was taken back',
    (stored) => {
      expect(withLineBreaksOf(stored, toTextareaValue(stored))).toBe(stored);
    },
  );

  it.each(['a\nb', 'one line'])('should keep the line breaks of an edit of %j', (stored) => {
    expect(withLineBreaksOf(stored, 'x\ny')).toBe('x\ny');
  });
});
