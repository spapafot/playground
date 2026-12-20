import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import {
  EXISTING_LOG_ALARM_ROLES_ONLY,
  LOG_ALARM_ROLE_DESCRIPTION,
  ROLE_NAME_TAKEN_ERROR,
  createLogAlarmRoles,
} from './log-alarm-roles.js';

const ROLE_NAME = 'CloudWatchLogAlarmRole_ab12';
const ROLE_ARN = `arn:aws:iam::000000000000:role/${ROLE_NAME}`;

const iamMock = mockClient(IAMClient);
const roles = createLogAlarmRoles(() => new IAMClient({ region: 'us-east-1' }));

describe('log alarm roles', () => {
  beforeEach(() => {
    iamMock.reset();
  });

  it('should use an existing role as it is', async () => {
    const resolved = await roles.resolve({ roleArn: ROLE_ARN });

    expect(resolved.roleArn).toBe(ROLE_ARN);
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should create a role CloudWatch Logs can assume, and delete it on undo', async () => {
    // Arrange
    iamMock
      .on(CreateRoleCommand)
      .resolves({ Role: { RoleName: ROLE_NAME, Arn: ROLE_ARN } as never });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock
      .on(GetRoleCommand)
      .resolves({ Role: { Description: LOG_ALARM_ROLE_DESCRIPTION } as never });
    iamMock
      .on(ListRolePoliciesCommand)
      .resolves({ PolicyNames: ['PlaygroundLogAlarmQueryPolicy'] });

    // Act
    const resolved = await roles.resolve({ newRoleName: ROLE_NAME });
    await resolved.undo();

    // Assert
    expect(resolved.roleArn).toBe(ROLE_ARN);
    const trust = JSON.parse(
      iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument ?? '{}',
    ) as { Statement: { Principal: { Service: string } }[] };
    expect(trust.Statement[0]?.Principal.Service).toBe('logs.amazonaws.com');
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: ROLE_NAME,
    });
  });

  it('should refuse a taken role name with a 400, which the form shows on the role field', async () => {
    // Arrange
    iamMock
      .on(CreateRoleCommand)
      .rejects(Object.assign(new Error('exists'), { name: 'EntityAlreadyExistsException' }));

    // Act
    const error: unknown = await roles.resolve({ newRoleName: ROLE_NAME }).catch((e) => e);

    // Assert: the app's error mapper keeps the 400, so it does not read as a taken alarm name
    expect(toApiError(error)).toEqual({
      status: 400,
      code: ROLE_NAME_TAKEN_ERROR,
      message: `A role named ${ROLE_NAME} already exists. Choose it as an existing role or enter another name.`,
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
  });

  it('should refuse new roles without IAM', async () => {
    await expect(
      EXISTING_LOG_ALARM_ROLES_ONLY.resolve({ newRoleName: ROLE_NAME }),
    ).rejects.toMatchObject({ $metadata: { httpStatusCode: 400 } });
  });
});
