import {
  AmplifyClient,
  DeleteAppCommand,
  GetAppCommand,
  ListBranchesCommand,
  NotFoundException,
} from '@aws-sdk/client-amplify';
import {
  DeleteTopicCommand,
  ListSubscriptionsByTopicCommand,
  ListTopicsCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import {
  DeleteWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLCommand,
  ListIPSetsCommand,
  ListResourcesForWebACLCommand,
  ListWebACLsCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from './amplify-test-utils.js';
import { deleteAppWithResources } from './delete-app.js';

const APP_ID = 'd1a2b3c4';
const APP_ARN = `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}`;
const TOPIC_ARN = `arn:aws:sns:us-east-1:000000000000:amplify-${APP_ID}`;
const WEB_ACL_ARN = `arn:aws:wafv2:us-east-1:000000000000:global/webacl/amplify-${APP_ID}/1`;

const amplifyMock = mockClient(AmplifyClient);
const snsMock = mockClient(SNSClient);
const wafMock = mockClient(WAFV2Client);

beforeEach(() => {
  amplifyMock.reset();
  snsMock.reset();
  wafMock.reset();
  amplifyMock.on(ListBranchesCommand).resolves({ branches: [] });
  amplifyMock.on(DeleteAppCommand).resolves({});
  snsMock.on(ListTopicsCommand).resolves({ Topics: [] });
  snsMock
    .on(ListSubscriptionsByTopicCommand)
    .resolves({ Subscriptions: [{ Protocol: 'email', Endpoint: 'team@example.com' }] });
  wafMock.on(ListWebACLsCommand).resolves({ WebACLs: [] });
  wafMock.on(ListIPSetsCommand).resolves({ IPSets: [] });
});

describe('deleteAppWithResources', () => {
  it('should delete the notification topic and the web ACL Playground made, then the app', async () => {
    // Arrange
    amplifyMock.on(GetAppCommand).resolves({
      app: {
        appId: APP_ID,
        appArn: APP_ARN,
        wafConfiguration: { webAclArn: WEB_ACL_ARN },
      } as never,
    });
    snsMock.on(ListTopicsCommand).resolves({ Topics: [{ TopicArn: TOPIC_ARN }] });
    wafMock.on(ListWebACLsCommand).resolves({
      WebACLs: [{ Name: `amplify-${APP_ID}`, Id: '1', ARN: WEB_ACL_ARN }],
    });
    wafMock.on(ListResourcesForWebACLCommand).resolves({ ResourceArns: [] });
    wafMock.on(GetWebACLCommand).resolves({ LockToken: 'lock' });

    // Act
    await deleteAppWithResources(createTestContext(), APP_ID);

    // Assert
    expect(snsMock.commandCalls(DeleteTopicCommand)[0]?.args[0].input).toEqual({
      TopicArn: TOPIC_ARN,
    });
    expect(wafMock.commandCalls(DisassociateWebACLCommand)).toHaveLength(1);
    expect(wafMock.commandCalls(DeleteWebACLCommand)[0]?.args[0].input).toMatchObject({
      Name: `amplify-${APP_ID}`,
    });
    expect(amplifyMock.commandCalls(DeleteAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
    });
  });

  it('should keep a notification topic that also feeds a queue', async () => {
    // Arrange
    amplifyMock.on(GetAppCommand).resolves({ app: { appId: APP_ID, appArn: APP_ARN } as never });
    snsMock.on(ListTopicsCommand).resolves({ Topics: [{ TopicArn: TOPIC_ARN }] });
    snsMock
      .on(ListSubscriptionsByTopicCommand)
      .resolves({ Subscriptions: [{ Protocol: 'sqs' }, { Protocol: 'email' }] });

    // Act
    await deleteAppWithResources(createTestContext(), APP_ID);

    // Assert
    expect(snsMock.commandCalls(DeleteTopicCommand)).toHaveLength(0);
    expect(amplifyMock.commandCalls(DeleteAppCommand)).toHaveLength(1);
  });

  it('should still delete the app when the clean-up fails', async () => {
    // Arrange
    amplifyMock.on(GetAppCommand).resolves({ app: { appId: APP_ID, appArn: APP_ARN } as never });
    snsMock.on(ListTopicsCommand).rejects(new Error('SNS is down'));
    wafMock.on(ListWebACLsCommand).rejects(new Error('WAF is down'));

    // Act
    await deleteAppWithResources(createTestContext(), APP_ID);

    // Assert
    expect(amplifyMock.commandCalls(DeleteAppCommand)).toHaveLength(1);
  });

  it('should report the error of DeleteApp for a missing app', async () => {
    // Arrange
    const notFound = new NotFoundException({
      message: 'App not found',
      $metadata: { httpStatusCode: 404 },
    });
    amplifyMock.on(GetAppCommand).rejects(notFound);
    amplifyMock.on(ListBranchesCommand).rejects(notFound);
    amplifyMock.on(DeleteAppCommand).rejects(notFound);

    // Act
    const deleting = deleteAppWithResources(createTestContext(), APP_ID);

    // Assert
    await expect(deleting).rejects.toBe(notFound);
  });
});
