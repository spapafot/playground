import {
  DescribeTableCommand,
  DynamoDBClient,
  GetResourcePolicyCommand,
  PolicyNotFoundException,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, onDemandTable } from '../dynamodb-test-fixtures.js';
import { createPoliciesService } from './policies-service.js';

const POLICY = '{"Version":"2012-10-17","Statement":[]}';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createPoliciesService(createTestContext());

function expectedRevisions(): (string | undefined)[] {
  return dynamodbMock
    .commandCalls(PutResourcePolicyCommand)
    .map((call) => call.args[0].input.ExpectedRevisionId);
}

describe('Policies service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(PutResourcePolicyCommand).resolves({ RevisionId: '2' });
    dynamodbMock.on(GetResourcePolicyCommand).resolves({ Policy: POLICY, RevisionId: '2' });
  });

  it.each([
    ['the revision that the page showed', { policy: POLICY, revisionId: '1' }, '1'],
    ['no policy when the page showed none', { policy: null, revisionId: null }, 'NO_POLICY'],
    ['nothing without a loaded policy', undefined, undefined],
  ])('should save on the condition of %s', async (_case, loaded, revision) => {
    // Act
    await service.putPolicy('orders', POLICY, loaded);

    // Assert
    expect(expectedRevisions()).toEqual([revision]);
  });

  it('should answer 409 when the policy has another revision by now', async () => {
    // Arrange
    dynamodbMock
      .on(PutResourcePolicyCommand)
      .rejects(new PolicyNotFoundException({ message: 'Another revision', $metadata: {} }));

    // Act
    const save = service.putPolicy('orders', POLICY, { policy: POLICY, revisionId: '1' });

    // Assert
    await expect(save).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      $metadata: { httpStatusCode: 409 },
    });
  });
});
