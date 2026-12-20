import { describe, expect, it } from 'vitest';

import { paramsFromDocumentation, parseSimpleYaml } from './documentation-params';

describe('paramsFromDocumentation', () => {
  it("should read the docs' example from the first yaml block", () => {
    // Arrange
    const markdown = [
      '## Echo',
      '```js',
      'not: this',
      '```',
      '``` yaml',
      'echo: <h1>Hello world</h1>',
      '```',
      '```yaml',
      'second: block',
      '```',
    ].join('\n');

    // Act
    const params = paramsFromDocumentation(markdown);

    // Assert
    expect(params).toEqual({ echo: '<h1>Hello world</h1>' });
  });

  it('should give nothing without a yaml block or when the block is not a mapping', () => {
    expect(paramsFromDocumentation('Just text')).toBeNull();
    expect(paramsFromDocumentation('```yaml\n- a\n- b\n```')).toBeNull();
    expect(paramsFromDocumentation('```yaml\na: [1, \n```')).toBeNull();
  });
});

describe('parseSimpleYaml', () => {
  it('should read nested mappings, lists, scalars and comments as the samples write them', () => {
    const yaml = [
      '# Calls an AWS API',
      'service: EC2',
      'api: describeInstances',
      'limit: 10',
      'ratio: 0.5',
      'dryRun: false',
      'nothing: ~',
      "quoted: 'it''s'",
      'double: "a: b"',
      'url: https://example.com/a # a link',
      'params:',
      '  Filters:',
      '    - Name: instance-state-name',
      '      Values:',
      '        - running',
      '        - stopped',
      'regions:',
      '- us-east-1',
      'flow: ["a", 1]',
    ].join('\n');

    expect(parseSimpleYaml(yaml)).toEqual({
      service: 'EC2',
      api: 'describeInstances',
      limit: 10,
      ratio: 0.5,
      dryRun: false,
      nothing: null,
      quoted: "it's",
      double: 'a: b',
      url: 'https://example.com/a',
      params: { Filters: [{ Name: 'instance-state-name', Values: ['running', 'stopped'] }] },
      regions: ['us-east-1'],
      flow: ['a', 1],
    });
  });

  it('should read literal and folded text blocks', () => {
    expect(parseSimpleYaml('html: |\n  <h1>Hi</h1>\n  <p>There</p>\ntext: >\n  a\n  b')).toEqual({
      html: '<h1>Hi</h1>\n<p>There</p>\n',
      text: 'a b\n',
    });
  });

  it('should give undefined for YAML it does not read', () => {
    expect(parseSimpleYaml('a: 1\n  b: 2')).toBeUndefined();
    expect(parseSimpleYaml('\ta: 1')).toBeUndefined();
    expect(parseSimpleYaml('just words')).toBeUndefined();
  });
});
