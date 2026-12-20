import { describe, expect, it } from 'vitest';

import { toAsciiTable, toCsv, toFileName } from './logs-export';

describe('logs export', () => {
  it('should quote CSV cells that hold commas, quotes or line breaks', () => {
    // Act
    const csv = toCsv(
      ['Timestamp', 'Message'],
      [
        ['t1', 'a,b'],
        ['t2', 'say "hi"\nbye'],
      ],
    );

    // Assert
    expect(csv).toBe('Timestamp,Message\r\nt1,"a,b"\r\nt2,"say ""hi""\nbye"');
  });

  it('should pad an ASCII table to the widest value of each column', () => {
    // Act
    const table = toAsciiTable(['Timestamp', 'Message'], [['t1', 'line\none']]);

    // Assert
    expect(table).toBe(
      ['Timestamp | Message', '----------|---------', 't1        | line one'].join('\n'),
    );
  });

  it('should name files after the log group without slashes', () => {
    expect(toFileName('/aws/lambda/orders', 'csv')).toBe('aws-lambda-orders.csv');
    expect(toFileName('///', 'txt')).toBe('logs.txt');
  });
});
