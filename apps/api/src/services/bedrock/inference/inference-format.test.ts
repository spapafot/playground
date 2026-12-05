import { describe, expect, it } from 'vitest';
import { fromBedrockTags, parseBedrockArn, toBedrockTags } from './inference-format.js';

describe('parseBedrockArn', () => {
  it('should keep the ":" of a model id inside the resource', () => {
    // Act
    const parts = parseBedrockArn(
      'arn:aws:bedrock:us-west-2::foundation-model/anthropic.claude-3-haiku-20240307-v1:0',
    );

    // Assert
    expect(parts).toEqual({
      region: 'us-west-2',
      accountId: '',
      resourceType: 'foundation-model',
      resourceId: 'anthropic.claude-3-haiku-20240307-v1:0',
    });
  });

  it('should read the account and id of a job ARN', () => {
    // Act
    const parts = parseBedrockArn(
      'arn:aws:bedrock:us-east-1:000000000000:model-invocation-job/00000j780jz4',
    );

    // Assert
    expect(parts).toMatchObject({ accountId: '000000000000', resourceId: '00000j780jz4' });
  });

  it('should return a value that is not an ARN as the resource id', () => {
    // Act
    const parts = parseBedrockArn('anthropic.claude-3-haiku-20240307-v1:0');

    // Assert
    expect(parts).toEqual({
      region: '',
      accountId: '',
      resourceType: '',
      resourceId: 'anthropic.claude-3-haiku-20240307-v1:0',
    });
  });
});

describe('Bedrock tags', () => {
  it('should convert between the tag map and the key/value list', () => {
    // Arrange
    const tags = { team: 'lc', empty: '' };

    // Act
    const list = toBedrockTags(tags);

    // Assert
    expect(list).toEqual([
      { key: 'team', value: 'lc' },
      { key: 'empty', value: '' },
    ]);
    expect(fromBedrockTags(list)).toEqual(tags);
    expect(fromBedrockTags(undefined)).toEqual({});
  });
});
