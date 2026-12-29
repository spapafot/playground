import { describe, expect, it } from 'vitest';

import { highlightTemplate } from './template-highlight';

const YAML = `# The shop
Description: |
  Type: not a key
  and "more"
Parameters:
  Size: {Type: Number, Default: 3}
Resources:
  Queue:
    Type: AWS::SQS::Queue # the queue
    Properties:
      QueueName: !Sub '\${Stage}-orders # no comment'
      VisibilityTimeout: 30
      FifoQueue: true
      Tags:
      - Key: url
        Value: https://example.com/#top
      - plain
`;

function tokensOf(body: string, kind: string): string[] {
  return highlightTemplate(body)
    .flat()
    .filter((token) => token.kind === kind)
    .map(({ text }) => text);
}

describe('highlightTemplate', () => {
  it.each([
    ['YAML', YAML],
    ['JSON', '{\n  "A": ["x \\" y", 1.5, true, null],\n  "B:": {}\n}'],
    ['broken text', 'Key: "open\n  - \'x\n:::\n# end'],
  ])('should keep every character of %s', (_format, body) => {
    const text = highlightTemplate(body)
      .map((line) => line.map((token) => token.text).join(''))
      .join('\n');

    expect(text).toBe(body);
  });

  it('should find the keys, values and comments of YAML', () => {
    expect(tokensOf(YAML, 'key')).toEqual([
      'Description:',
      'Parameters:',
      'Size:',
      'Resources:',
      'Queue:',
      'Type:',
      'Properties:',
      'QueueName:',
      'VisibilityTimeout:',
      'FifoQueue:',
      'Tags:',
      'Key:',
      'Value:',
    ]);
    expect(tokensOf(YAML, 'comment')).toEqual(['# The shop', '# the queue']);
    expect(tokensOf(YAML, 'tag')).toEqual(['!Sub']);
    expect(tokensOf(YAML, 'string')).toEqual(["'${Stage}-orders # no comment'"]);
    expect(tokensOf(YAML, 'literal')).toEqual(['30', 'true']);
  });

  it('should tell the keys of JSON from its texts', () => {
    const body = '{"Resources": {"Queue": {"Type": "AWS::SQS::Queue", "Size": 30}}}';

    expect(tokensOf(body, 'key')).toEqual(['"Resources"', '"Queue"', '"Type"', '"Size"']);
    expect(tokensOf(body, 'string')).toEqual(['"AWS::SQS::Queue"']);
    expect(tokensOf(body, 'literal')).toEqual(['30']);
  });

  it('should read Windows line ends as one', () => {
    expect(highlightTemplate('A: 1\r\nB: 2')).toHaveLength(2);
  });
});
