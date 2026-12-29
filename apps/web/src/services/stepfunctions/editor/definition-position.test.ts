import { describe, expect, it } from 'vitest';

import { lineOfPointer } from './definition-position';

const DEFINITION = `{
  "StartAt": "Check",
  "States": {
    "Check": {
      "Type": "Choice",
      "Choices": [
        { "Variable": "$.a", "Next": "Pay" },
        {
          "Variable": "$.b",
          "Next": "Nowhere"
        }
      ]
    },
    "Pay/now": { "Type": "Task" }
  }
}`;

describe('lineOfPointer', () => {
  it.each([
    ['/StartAt', 2],
    ['/States/Check', 4],
    ['/States/Check/Choices/0/Next', 7],
    ['/States/Check/Choices/1/Next', 10],
    ['/States/Pay~1now/Type', 14],
  ])('should find the line of %s', (pointer, line) => {
    expect(lineOfPointer(DEFINITION, pointer)).toBe(line);
  });

  it('should give the line of the last part that the text has', () => {
    expect(lineOfPointer(DEFINITION, '/States/Check/Default')).toBe(4);
  });

  it('should not take a value for a key', () => {
    expect(lineOfPointer('{\n"a": "States",\n"States": {}\n}', '/States')).toBe(3);
  });

  it('should have no line for a part that is missing', () => {
    expect(lineOfPointer(DEFINITION, '/TimeoutSeconds')).toBeNull();
  });
});
