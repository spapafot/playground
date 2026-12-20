import { describe, expect, it } from 'vitest';
import { callRoute } from '../iam-test-context.js';
import { accessLevelOf, type PolicyService, toActions } from './policy-actions-service.js';
import { createPolicyActionsRoutes } from './routes.js';

describe('policy actions', () => {
  it('should list the services with their actions and access levels', async () => {
    // Act
    const response = await callRoute(createPolicyActionsRoutes(), '/policy-actions');

    // Assert
    const services = (response.body?.services ?? []) as PolicyService[];
    const sqs = services.find(({ prefix }) => prefix === 'sqs');
    expect(sqs?.name).toBe('SQS');
    expect(sqs?.actions).toEqual(
      expect.arrayContaining([
        { name: 'SendMessage', accessLevel: 'Write' },
        { name: 'ReceiveMessage', accessLevel: 'Read' },
        { name: 'ListQueues', accessLevel: 'List' },
        { name: 'TagQueue', accessLevel: 'Tagging' },
        { name: 'AddPermission', accessLevel: 'Permissions' },
      ]),
    );
    const s3 = services.find(({ prefix }) => prefix === 's3');
    expect(s3?.actions).toContainEqual({ name: 'ListBucket', accessLevel: 'List' });
  });

  it('should name Lambda invocations by their IAM action', () => {
    // Act
    const actions = toActions('lambda', {
      InvokeCommand: class {},
      InvokeWithResponseStreamCommand: class {},
      $Command: class {},
      LambdaClient: class {},
    });

    // Assert
    expect(actions).toEqual([{ name: 'InvokeFunction', accessLevel: 'Write' }]);
  });

  it('should put policy changes under permissions management', () => {
    // Act
    const levels = ['PutRolePolicy', 'CreateGrant', 'GetPolicy', 'CreateQueue'].map(accessLevelOf);

    // Assert
    expect(levels).toEqual(['Permissions', 'Permissions', 'Read', 'Write']);
  });
});
