import {
  AccessAnalyzerClient,
  CreateAnalyzerCommand,
  CreateArchiveRuleCommand,
  DeleteAnalyzerCommand,
  GetArchiveRuleCommand,
  UpdateArchiveRuleCommand,
} from '@aws-sdk/client-accessanalyzer';
import {
  CreateLoginProfileCommand,
  CreateOpenIDConnectProviderCommand,
  CreatePolicyCommand,
  CreatePolicyVersionCommand,
  CreateRoleCommand,
  CreateUserCommand,
  DeleteOpenIDConnectProviderCommand,
  GetOpenIDConnectProviderCommand,
  GetPolicyCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
  TagRoleCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateOpenIDConnectProviderThumbprintCommand,
  UpdateRoleCommand,
} from '@aws-sdk/client-iam';
import { expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const TWO_HOURS = 7200;
const TEST_PASSWORD = 'Correct-horse-1';

function policy(action: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Action: action, Resource: '*' }],
  });
}

function trustPolicy(service: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Principal: { Service: service }, Action: 'sts:AssumeRole' }],
  });
}

/**
 * Entities made with the SDK and changed there again while a page of Playground is open. A save
 * through the routes changes only its own setting, or is refused.
 */
describeLive('IAM saves against the live emulator', () => {
  const app = liveApp();
  const config = loadConfig();
  const clients = new ClientFactory(config, new EmulatorConnection(config));
  const iam = clients.provider('iam-saves', (base) => new IAMClient(base));
  const analyzer = clients.provider('analyzer-saves', (base) => new AccessAnalyzerClient(base));

  async function send(method: string, path: string, body?: unknown): Promise<number> {
    const response = await app.request(`/api/iam${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return response.status;
  }

  it('should keep what changed elsewhere in a role', async () => {
    // Arrange
    const RoleName = uniqueName('lc-iam-saves');
    const path = `/roles/${RoleName}`;
    const opened = trustPolicy('ec2.amazonaws.com');
    const changed = trustPolicy('ecs-tasks.amazonaws.com');
    await iam().send(
      new CreateRoleCommand({
        RoleName,
        Description: 'Before',
        AssumeRolePolicyDocument: opened,
        Tags: [{ Key: 'team', Value: 'orders' }],
      }),
    );
    const readRole = async () => (await iam().send(new GetRoleCommand({ RoleName }))).Role;
    try {
      await iam().send(
        new UpdateRoleCommand({
          RoleName,
          Description: 'Before',
          MaxSessionDuration: TWO_HOURS,
          MaxSigninSessionDuration: TWO_HOURS,
        }),
      );
      await iam().send(new UpdateAssumeRolePolicyCommand({ RoleName, PolicyDocument: changed }));
      await iam().send(
        new TagRoleCommand({ RoleName, Tags: [{ Key: 'elsewhere', Value: 'yes' }] }),
      );
      await iam().send(
        new PutRolePolicyCommand({
          RoleName,
          PolicyName: 'taken',
          PolicyDocument: policy('logs:*'),
        }),
      );
      const document = trustPolicy('lambda.amazonaws.com');
      const inlinePolicy = { document: policy('s3:*'), loaded: null };

      // Act
      const statuses = {
        summary: await send('PATCH', path, {
          description: 'After',
          maxSessionDuration: 3600,
          loaded: { description: 'Before', maxSessionDuration: 3600 },
        }),
        oldTrustPolicy: await send('PUT', `${path}/trust-policy`, { document, loaded: opened }),
        tags: await send('PUT', `${path}/tags`, {
          tags: { team: 'stock' },
          loaded: { team: 'orders' },
        }),
        takenName: await send('PUT', `${path}/inline-policies/taken`, inlinePolicy),
        freeName: await send('PUT', `${path}/inline-policies/free`, inlinePolicy),
      };

      // Assert
      expect(statuses).toEqual({
        summary: HTTP_NO_CONTENT,
        oldTrustPolicy: HTTP_CONFLICT,
        tags: HTTP_NO_CONTENT,
        takenName: HTTP_CONFLICT,
        freeName: HTTP_NO_CONTENT,
      });
      const role = await readRole();
      expect(role).toMatchObject({
        Description: 'After',
        MaxSessionDuration: TWO_HOURS,
        MaxSigninSessionDuration: TWO_HOURS,
      });
      expect(JSON.parse(decodeURIComponent(role?.AssumeRolePolicyDocument ?? ''))).toEqual(
        JSON.parse(changed),
      );
      expect(Object.fromEntries((role?.Tags ?? []).map(({ Key, Value }) => [Key, Value]))).toEqual({
        team: 'stock',
        elsewhere: 'yes',
      });
      const { PolicyDocument = '' } = await iam().send(
        new GetRolePolicyCommand({ RoleName, PolicyName: 'taken' }),
      );
      expect(JSON.parse(decodeURIComponent(PolicyDocument))).toEqual(JSON.parse(policy('logs:*')));

      // A second save, made from the new policy, goes through
      expect(await send('PUT', `${path}/trust-policy`, { document, loaded: changed })).toBe(
        HTTP_NO_CONTENT,
      );
    } finally {
      await send('DELETE', path);
    }
  });

  it('should refuse a policy version that was not made from the default one', async () => {
    // Arrange
    const { Policy } = await iam().send(
      new CreatePolicyCommand({
        PolicyName: uniqueName('lc-iam-saves'),
        PolicyDocument: policy('s3:*'),
      }),
    );
    const PolicyArn = Policy?.Arn ?? '';
    const path = `/policies/${encodeURIComponent(PolicyArn)}`;
    try {
      await iam().send(
        new CreatePolicyVersionCommand({
          PolicyArn,
          PolicyDocument: policy('sqs:*'),
          SetAsDefault: true,
        }),
      );
      const document = policy('sns:*');

      // Act
      const refused = await send('POST', `${path}/versions`, {
        document,
        loaded: { defaultVersionId: 'v1' },
      });
      const afterRefusal = await iam().send(new GetPolicyCommand({ PolicyArn }));
      const saved = await send('POST', `${path}/versions`, {
        document,
        loaded: { defaultVersionId: 'v2' },
      });

      // Assert
      expect([refused, saved]).toEqual([HTTP_CONFLICT, HTTP_CREATED]);
      expect(afterRefusal.Policy?.DefaultVersionId).toBe('v2');
    } finally {
      await send('DELETE', path);
    }
  });

  it('should not replace a console password that was set elsewhere', async () => {
    // Arrange
    const UserName = uniqueName('lc-iam-saves');
    const path = `/users/${UserName}/login-profile`;
    const access = { passwordType: 'autogenerated', passwordResetRequired: true };
    await iam().send(new CreateUserCommand({ UserName }));
    try {
      const { LoginProfile } = await iam().send(
        new CreateLoginProfileCommand({ UserName, Password: TEST_PASSWORD }),
      );

      // Act
      const refused = await send('PUT', path, { ...access, loaded: null });
      const createDate = LoginProfile?.CreateDate?.toISOString();
      const saved = await send('PUT', path, { ...access, loaded: { createDate } });

      // Assert
      expect([refused, saved]).toEqual([HTTP_CONFLICT, HTTP_OK]);
    } finally {
      await send('DELETE', `/users/${UserName}`);
    }
  });

  it('should add no user to a group when one of them does not exist', async () => {
    // Arrange
    const UserName = uniqueName('lc-iam-saves');
    const groupName = uniqueName('lc-iam-saves');
    await iam().send(new CreateUserCommand({ UserName }));
    try {
      // Act
      const created = await send('POST', '/groups', {
        groupName,
        userNames: [UserName, 'lc-iam-missing'],
      });

      // Assert
      expect(created).toBe(HTTP_NOT_FOUND);
      expect(await send('GET', `/groups/${groupName}`)).toBe(HTTP_NOT_FOUND);
    } finally {
      await send('DELETE', `/users/${UserName}`);
    }
  });

  it('should keep a thumbprint that was added elsewhere', async () => {
    // Arrange
    const thumbprint = (character: string) => character.repeat(40);
    const { OpenIDConnectProviderArn = '' } = await iam().send(
      new CreateOpenIDConnectProviderCommand({
        Url: `https://${uniqueName('lc-iam-saves')}.example.com`,
        ClientIDList: ['app'],
        ThumbprintList: [thumbprint('a')],
      }),
    );
    try {
      await iam().send(
        new UpdateOpenIDConnectProviderThumbprintCommand({
          OpenIDConnectProviderArn,
          ThumbprintList: [thumbprint('a'), thumbprint('b')],
        }),
      );

      // Act
      const status = await send(
        'PUT',
        `/identity-providers/${encodeURIComponent(OpenIDConnectProviderArn)}/thumbprints`,
        { thumbprints: [thumbprint('c')], loaded: [thumbprint('a')] },
      );

      // Assert
      expect(status).toBe(HTTP_NO_CONTENT);
      const provider = await iam().send(
        new GetOpenIDConnectProviderCommand({ OpenIDConnectProviderArn }),
      );
      expect(provider.ThumbprintList).toEqual([thumbprint('b'), thumbprint('c')]);
    } finally {
      await iam().send(new DeleteOpenIDConnectProviderCommand({ OpenIDConnectProviderArn }));
    }
  });

  it('should refuse archive rule criteria that were made from old ones', async () => {
    // Arrange: a criterion that the form has no field for
    const analyzerName = uniqueName('lc-iam-saves');
    const rule = { analyzerName, ruleName: 'known' };
    const changed = {
      'condition.aws:PrincipalOrgID': { exists: true },
      isPublic: { eq: ['true'] },
    };
    await analyzer().send(new CreateAnalyzerCommand({ analyzerName, type: 'ACCOUNT' }));
    try {
      await analyzer().send(
        new CreateArchiveRuleCommand({ ...rule, filter: { isPublic: { eq: ['true'] } } }),
      );
      const opened = [{ key: 'isPublic', operator: 'eq', values: ['true'] }];
      await analyzer().send(new UpdateArchiveRuleCommand({ ...rule, filter: changed }));

      const orgCriterion = {
        key: 'condition.aws:PrincipalOrgID',
        operator: 'exists',
        values: ['true'],
      };
      const save = (loaded: unknown[]) =>
        send('PUT', `/access-analyzer/analyzers/${analyzerName}/archive-rules/known`, {
          criteria: [orgCriterion, { key: 'isPublic', operator: 'eq', values: ['false'] }],
          loaded: { criteria: loaded },
        });
      const readFilter = async () =>
        (await analyzer().send(new GetArchiveRuleCommand(rule))).archiveRule?.filter;

      // Act
      const refused = await save(opened);
      const afterRefusal = await readFilter();
      const saved = await save([orgCriterion, ...opened]);

      // Assert
      expect([refused, saved]).toEqual([HTTP_CONFLICT, HTTP_NO_CONTENT]);
      expect(afterRefusal).toEqual(changed);
      expect(await readFilter()).toEqual({ ...changed, isPublic: { eq: ['false'] } });
    } finally {
      await analyzer().send(new DeleteAnalyzerCommand({ analyzerName }));
    }
  });
});
