import { CreateRoleCommand, GetRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { describe, expect, it } from 'vitest';
import { ensureDeliveryLoggingRoles, toDeliveryLogging } from './delivery-logging.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/SNSFailureFeedback';

describe('toDeliveryLogging', () => {
  it('should list only the protocols that have a role', () => {
    // Arrange
    const attributes = {
      SQSSuccessFeedbackRoleArn: '',
      SQSSuccessFeedbackSampleRate: '100',
      HTTPFailureFeedbackRoleArn: ROLE_ARN,
      LambdaSuccessFeedbackRoleArn: ROLE_ARN,
      LambdaSuccessFeedbackSampleRate: '25',
    };

    // Act
    const deliveryLogging = toDeliveryLogging(attributes);

    // Assert
    expect(deliveryLogging).toEqual([
      {
        protocol: 'Lambda',
        successRoleArn: ROLE_ARN,
        failureRoleArn: null,
        successSampleRate: 25,
      },
      { protocol: 'HTTP', successRoleArn: null, failureRoleArn: ROLE_ARN, successSampleRate: null },
    ]);
  });
});

describe('ensureDeliveryLoggingRoles', () => {
  it('should create only the role that is missing', async () => {
    // Arrange
    const iamMock = mockClient(IAMClient);
    const notFound = Object.assign(new Error('missing'), { name: 'NoSuchEntityException' });
    const role = (name: string) => ({
      RoleName: name,
      Arn: `arn:aws:iam::000000000000:role/${name}`,
      Path: '/',
      RoleId: 'AROA',
      CreateDate: new Date(),
    });
    iamMock
      .on(GetRoleCommand, { RoleName: 'SNSSuccessFeedback' })
      .resolves({ Role: role('SNSSuccessFeedback') });
    iamMock.on(GetRoleCommand, { RoleName: 'SNSFailureFeedback' }).rejects(notFound);
    iamMock.on(CreateRoleCommand).resolves({ Role: role('SNSFailureFeedback') });

    // Act
    const roles = await ensureDeliveryLoggingRoles(new IAMClient({ region: 'us-east-1' }));

    // Assert
    expect(roles).toEqual({
      successRoleArn: 'arn:aws:iam::000000000000:role/SNSSuccessFeedback',
      failureRoleArn: ROLE_ARN,
    });
    expect(
      iamMock.commandCalls(CreateRoleCommand).map((call) => call.args[0].input.RoleName),
    ).toEqual(['SNSFailureFeedback']);
  });
});
