import { describe, expect, it } from 'vitest';

import { cronExpressionError } from './cron-expression';

describe('cronExpressionError', () => {
  it.each([
    '*/5 * * * *',
    '0 9 * * MON-FRI',
    '0 9 * * sun,tue',
    '0-30/10 9 1-5,10 JAN *',
    '5/10 9 ? * 7',
    ' 0  9 * * * ',
  ])('should accept "%s"', (expression) => {
    expect(cronExpressionError(expression)).toBeUndefined();
  });

  it.each([
    ['99 99 * * *', '"99" is not a valid minute. Use 0-59.'],
    ['0 24 * * *', '"24" is not a valid hour. Use 0-23.'],
    ['0 9 0 * *', '"0" is not a valid day of month. Use 1-31.'],
    ['0 9 * 13 *', '"13" is not a valid month. Use 1-12 or JAN-DEC.'],
    ['0 9 * * 8', '"8" is not a valid day of week. Use 0-7 or SUN-SAT.'],
    ['30-10 9 * * *', '"30-10" is not a valid minute. Use 0-59.'],
    ['*/0 9 * * *', '"*/0" is not a valid minute. Use 0-59.'],
    ['*/90 9 * * *', '"*/90" is not a valid minute. Use 0-59.'],
    ['0 9 L * *', '"L" is not a valid day of month. Use 1-31.'],
    ['0, 9 * * *', '"0," is not a valid minute. Use 0-59.'],
  ])('should name the wrong field of "%s"', (expression, message) => {
    expect(cronExpressionError(expression)).toBe(message);
  });

  it.each(['0 9 * *', '0 9 * * * *', '@daily', ''])(
    'should ask for five fields in "%s"',
    (expression) => {
      expect(cronExpressionError(expression)).toContain('Enter five fields');
    },
  );
});
