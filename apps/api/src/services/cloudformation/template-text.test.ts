import { describe, expect, it } from 'vitest';
import { readTransforms } from './template-text.js';

describe('readTransforms', () => {
  it.each([
    ['Transform: AWS::Serverless-2016-10-31\nResources: {}', ['AWS::Serverless-2016-10-31']],
    [
      "Transform:\n  - 'AWS::LanguageExtensions' # AWS::Other\n  - AWS::Serverless-2016-10-31\n",
      ['AWS::LanguageExtensions', 'AWS::Serverless-2016-10-31'],
    ],
    [
      '{"Transform":["AWS::LanguageExtensions","123456789012::Tags"]}',
      ['AWS::LanguageExtensions', '123456789012::Tags'],
    ],
    ['Transform: {Name: AWS::Include, Parameters: {Location: s3://a/b}}\n', ['AWS::Include']],
    ['Resources:\n  Queue: {Type: AWS::SQS::Queue}\n', []],
    ['{Transform: AWS::Include}', []],
  ])('should read the names in %s', (template, expected) => {
    expect(readTransforms(template)).toEqual(expected);
  });
});
