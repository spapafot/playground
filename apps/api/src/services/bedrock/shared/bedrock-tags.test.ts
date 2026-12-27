import {
  BedrockClient,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock';
import {
  BedrockAgentClient,
  ListTagsForResourceCommand as ListAgentTagsCommand,
  TagResourceCommand as TagAgentResourceCommand,
  UntagResourceCommand as UntagAgentResourceCommand,
} from '@aws-sdk/client-bedrock-agent';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  fromBedrockTags,
  saveAgentResourceTags,
  saveResourceTags,
  toBedrockTags,
} from './bedrock-tags.js';

const ARN = 'arn:aws:bedrock:us-east-1:000000000000:guardrail/abc123def456';
const bedrockMock = mockClient(BedrockClient);
const agentMock = mockClient(BedrockAgentClient);

function refusal(): ValidationException {
  return new ValidationException({ message: 'Bad tag.', $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  bedrockMock.reset();
  agentMock.reset();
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

  it('should leave alone a tag that was added after the dialog was opened', async () => {
    // Arrange
    bedrockMock
      .on(ListTagsForResourceCommand)
      .resolves({ tags: toBedrockTags({ team: 'lc', added: 'elsewhere', old: 'x' }) });
    bedrockMock.on(TagResourceCommand).resolves({});
    bedrockMock.on(UntagResourceCommand).resolves({});

    // Act
    await saveResourceTags(new BedrockClient({}), ARN, {
      tags: { team: 'core' },
      loaded: { team: 'lc', old: 'x' },
    });

    // Assert
    expect(bedrockMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceARN: ARN,
      tagKeys: ['old'],
    });
    expect(bedrockMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceARN: ARN,
      tags: [{ key: 'team', value: 'core' }],
    });
  });

  it('should add the removed tags again when tagging fails', async () => {
    // Arrange
    bedrockMock.on(ListTagsForResourceCommand).resolves({ tags: toBedrockTags({ old: 'x' }) });
    bedrockMock.on(UntagResourceCommand).resolves({});
    bedrockMock.on(TagResourceCommand).rejectsOnce(refusal()).resolves({});

    // Act
    const save = saveResourceTags(new BedrockClient({}), ARN, { tags: { bad: 'tag' } });

    // Assert
    await expect(save).rejects.toThrow('Bad tag.');
    expect(bedrockMock.commandCalls(TagResourceCommand)[1]?.args[0].input).toEqual({
      resourceARN: ARN,
      tags: [{ key: 'old', value: 'x' }],
    });
  });

  it('should add the removed tags of a knowledge base again when tagging fails', async () => {
    // Arrange
    agentMock.on(ListAgentTagsCommand).resolves({ tags: { old: 'x' } });
    agentMock.on(UntagAgentResourceCommand).resolves({});
    agentMock.on(TagAgentResourceCommand).rejectsOnce(refusal()).resolves({});

    // Act
    const save = saveAgentResourceTags(new BedrockAgentClient({}), ARN, { tags: { bad: 'tag' } });

    // Assert
    await expect(save).rejects.toThrow('Bad tag.');
    expect(agentMock.commandCalls(TagAgentResourceCommand)[1]?.args[0].input).toEqual({
      resourceArn: ARN,
      tags: { old: 'x' },
    });
  });
});
