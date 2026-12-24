import {
  AuthorizeSecurityGroupEgressCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateLaunchTemplateCommand,
  CreateSecurityGroupCommand,
  CreateTagsCommand,
  DeleteLaunchTemplateCommand,
  DeleteSecurityGroupCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  CreateClusterCommand,
  CreateServiceCommand,
  DeleteClusterCommand,
  DeleteServiceCommand,
  DeregisterTaskDefinitionCommand,
  ECSClient,
  RegisterTaskDefinitionCommand,
} from '@aws-sdk/client-ecs';
import { CreateDBClusterCommand, DeleteDBClusterCommand, RDSClient } from '@aws-sdk/client-rds';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { RelatedResource } from './related-resources-service.js';
import type {
  PrefixListSummary,
  RuleChangesPreview,
  RuleInput,
  SecurityGroupDetail,
  SecurityGroupRuleSummary,
  SecurityGroupSummary,
} from './security-groups-service.js';

const NAME_PREFIX = 'lc-ec2-net-sg';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getSeedClient = clients.provider(
  'ec2-security-groups-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const getEcsClient = clients.provider(
  'ec2-security-groups-live-ecs',
  (baseConfig) => new ECSClient(baseConfig),
);
const getRdsClient = clients.provider(
  'ec2-security-groups-live-rds',
  (baseConfig) => new RDSClient(baseConfig),
);
const createdGroupIds = new Set<string>();

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/security-groups${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function putTags(resourceId: string, body: object) {
  return app.request(`/api/ec2/tags/${resourceId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** An existing rule with a CIDR source, as the editor sends it. */
function ruleInputOf(rule: SecurityGroupRuleSummary | undefined): RuleInput {
  if (!rule) throw new Error('The group has no such rule');
  const { ruleId, ipProtocol, fromPort, toPort, cidrIpv4 } = rule;
  return { ruleId, ipProtocol, fromPort, toPort, cidrIpv4: cidrIpv4 ?? undefined };
}

async function getGroup(groupId: string): Promise<SecurityGroupDetail> {
  const response = await send(`/${groupId}`, 'GET');
  expect(response.status).toBe(200);
  return ((await response.json()) as { securityGroup: SecurityGroupDetail }).securityGroup;
}

async function createGroup(body: Record<string, unknown>): Promise<string> {
  const response = await send('', 'POST', body);
  expect(response.status).toBe(HTTP_CREATED);
  const { securityGroup } = (await response.json()) as { securityGroup: { groupId: string } };
  createdGroupIds.add(securityGroup.groupId);
  return securityGroup.groupId;
}

afterAll(async () => {
  for (const groupId of createdGroupIds) {
    await getSeedClient()
      .send(new DeleteSecurityGroupCommand({ GroupId: groupId }))
      .catch(() => undefined);
  }
});

describeLive('EC2 security groups against the emulator', () => {
  it('should create a group with its rules, keep the default egress rule and list it', async () => {
    // Arrange
    const groupName = uniqueName(NAME_PREFIX);
    const sshRule: RuleInput = {
      ipProtocol: 'tcp',
      fromPort: 22,
      toPort: 22,
      cidrIpv4: '10.0.0.0/8',
      description: 'ssh',
    };

    // Act
    const groupId = await createGroup({
      groupName,
      description: 'Playground live test',
      inboundRules: [sshRule],
      outboundRules: [{ ipProtocol: '-1', fromPort: null, toPort: null, cidrIpv4: '0.0.0.0/0' }],
      tags: [{ key: 'Name', value: 'live' }],
    });

    // Assert
    const group = await getGroup(groupId);
    expect(group).toMatchObject({ groupName, name: 'live', inboundRuleCount: 1 });
    expect(group.inboundRules).toEqual([
      expect.objectContaining({ ipProtocol: 'tcp', fromPort: 22, cidrIpv4: '10.0.0.0/8' }),
    ]);
    expect(group.outboundRules).toEqual([
      expect.objectContaining({ ipProtocol: '-1', cidrIpv4: '0.0.0.0/0', fromPort: null }),
    ]);
    const list = (await (await send('', 'GET')).json()) as {
      securityGroups: SecurityGroupSummary[];
    };
    expect(list.securityGroups.map((item) => item.groupId)).toContain(groupId);
  });

  it('should keep the IDs of modified rules and re-create rules whose source kind changed', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
      inboundRules: [
        { ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' },
        { ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv4: '10.1.0.0/16' },
        { ipProtocol: 'tcp', fromPort: 80, toPort: 80, cidrIpv4: '10.2.0.0/16' },
      ],
    });
    const before = await getGroup(groupId);
    const ruleForPort = (port: number) => {
      const rule = before.inboundRules.find((candidate) => candidate.fromPort === port);
      if (!rule) throw new Error(`No rule for port ${port}`);
      return rule;
    };
    const ssh = ruleForPort(22);
    const https = ruleForPort(443);
    const http = ruleForPort(80);

    // Act
    const rules: RuleInput[] = [
      {
        ruleId: ssh.ruleId,
        ipProtocol: 'tcp',
        fromPort: 2222,
        toPort: 2222,
        cidrIpv4: '10.0.0.0/8',
        description: 'moved',
      },
      { ruleId: https.ruleId, ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv6: '::/0' },
      { ipProtocol: '-1', fromPort: null, toPort: null, referencedGroupId: groupId },
    ];
    const response = await send(`/${groupId}/inbound-rules`, 'PUT', {
      loaded: before.inboundRules,
      rules,
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    const after = await getGroup(groupId);
    const afterById = new Map(after.inboundRules.map((rule) => [rule.ruleId, rule]));
    expect(afterById.get(ssh.ruleId)).toMatchObject({ fromPort: 2222, description: 'moved' });
    expect(afterById.has(https.ruleId)).toBe(false);
    expect(afterById.has(http.ruleId)).toBe(false);
    expect(after.inboundRules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cidrIpv6: '::/0', fromPort: 443 }),
        expect.objectContaining({
          referencedGroupId: groupId,
          referencedGroupName: after.groupName,
        }),
      ]),
    );
    expect(after.inboundRules).toHaveLength(3);
  });

  it('should keep the tags of a rule when the rule is modified', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
      inboundRules: [{ ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' }],
    });
    const loaded = (await getGroup(groupId)).inboundRules;
    const ruleId = loaded[0]?.ruleId ?? '';
    const tagged = await app.request(`/api/ec2/tags/${ruleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: [{ key: 'Name', value: 'office' }] }),
    });
    expect(tagged.status).toBe(HTTP_NO_CONTENT);

    // Act
    const rules: RuleInput[] = [
      { ruleId, ipProtocol: 'tcp', fromPort: 2222, toPort: 2222, cidrIpv4: '10.0.0.0/8' },
    ];
    const response = await send(`/${groupId}/inbound-rules`, 'PUT', { loaded, rules });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getGroup(groupId)).inboundRules).toEqual([
      expect.objectContaining({
        ruleId,
        fromPort: 2222,
        name: 'office',
        tags: [{ key: 'Name', value: 'office' }],
      }),
    ]);
  });

  describe.each([['inbound'], ['outbound']] as const)(
    'a group made through the SDK with %s rules',
    (direction) => {
      const path = `${direction}-rules`;

      async function createSdkGroup(): Promise<string> {
        const created = await getSeedClient().send(
          new CreateSecurityGroupCommand({
            GroupName: uniqueName(NAME_PREFIX),
            Description: 'Playground live test',
          }),
        );
        const groupId = created.GroupId ?? '';
        createdGroupIds.add(groupId);
        return groupId;
      }

      async function authorize(groupId: string, port: number, cidr: string): Promise<void> {
        const input = {
          GroupId: groupId,
          IpPermissions: [
            { IpProtocol: 'tcp', FromPort: port, ToPort: port, IpRanges: [{ CidrIp: cidr }] },
          ],
        };
        if (direction === 'inbound') {
          await getSeedClient().send(new AuthorizeSecurityGroupIngressCommand(input));
        } else {
          await getSeedClient().send(new AuthorizeSecurityGroupEgressCommand(input));
        }
      }

      async function rulesOf(groupId: string): Promise<SecurityGroupRuleSummary[]> {
        const group = await getGroup(groupId);
        return direction === 'inbound' ? group.inboundRules : group.outboundRules;
      }

      it('should keep a rule that was added while the editor was open', async () => {
        // Arrange
        const groupId = await createSdkGroup();
        await authorize(groupId, 22, '10.0.0.0/8');
        const loaded = await rulesOf(groupId);
        await authorize(groupId, 9998, '10.9.0.0/16');

        // Act
        const saved = await send(`/${groupId}/${path}`, 'PUT', {
          loaded,
          rules: loaded.map((rule) => ({
            ...ruleInputOf(rule),
            description: rule.fromPort === 22 ? 'office' : undefined,
          })),
        });

        // Assert
        expect(saved.status).toBe(HTTP_NO_CONTENT);
        const after = await rulesOf(groupId);
        expect(after).toHaveLength(loaded.length + 1);
        expect(after).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ fromPort: 9998, cidrIpv4: '10.9.0.0/16' }),
            expect.objectContaining({ fromPort: 22, description: 'office' }),
          ]),
        );
      });

      it('should keep the removed rules when a new rule names a group that is gone', async () => {
        // Arrange
        const groupId = await createSdkGroup();
        await authorize(groupId, 22, '10.0.0.0/8');
        const loaded = await rulesOf(groupId);
        const goneGroupId = await createSdkGroup();
        await getSeedClient().send(new DeleteSecurityGroupCommand({ GroupId: goneGroupId }));

        // Act
        const saved = await send(`/${groupId}/${path}`, 'PUT', {
          loaded,
          rules: [
            { ipProtocol: 'tcp', fromPort: 443, toPort: 443, referencedGroupId: goneGroupId },
          ],
        });

        // Assert
        expect(saved.status).toBeGreaterThanOrEqual(HTTP_BAD_REQUEST);
        const { error } = (await saved.json()) as { error: { message: string } };
        expect(error.message).toContain(goneGroupId);
        expect(await rulesOf(groupId)).toEqual(loaded);
      });
    },
  );

  it('should keep rules and tags that another client added after the page loaded', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
      inboundRules: [
        { ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' },
        { ipProtocol: 'tcp', fromPort: 80, toPort: 80, cidrIpv4: '10.0.0.0/8' },
      ],
      tags: [{ key: 'team', value: 'web' }],
    });
    const loaded = await getGroup(groupId);
    const client = getSeedClient();
    await client.send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: groupId,
        IpPermissions: [
          { IpProtocol: 'icmp', FromPort: 3, ToPort: 4, IpRanges: [{ CidrIp: '10.0.0.0/8' }] },
        ],
      }),
    );
    await client.send(
      new CreateTagsCommand({ Resources: [groupId], Tags: [{ Key: 'cost', Value: '7' }] }),
    );
    const [ssh, http] = loaded.inboundRules;

    // Act
    const saved = await send(`/${groupId}/inbound-rules`, 'PUT', {
      loaded: loaded.inboundRules,
      rules: [
        { ...ruleInputOf(ssh), cidrIpv4: '10.1.0.0/16' },
        { ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv4: '10.0.0.0/8' },
      ],
    });
    const tagged = await putTags(groupId, {
      loaded: loaded.tags,
      tags: [{ key: 'Name', value: 'office' }],
    });
    const stale = await send(`/${groupId}/inbound-rules`, 'PUT', {
      loaded: loaded.inboundRules,
      rules: [ruleInputOf(ssh)],
    });

    // Assert
    expect([saved.status, tagged.status, stale.status]).toEqual([
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
      HTTP_CONFLICT,
    ]);
    const after = await getGroup(groupId);
    expect(after.inboundRules.map((rule) => [rule.fromPort, rule.toPort]).sort()).toEqual([
      [22, 22],
      [3, 4],
      [443, 443],
    ]);
    expect(after.inboundRules.map((rule) => rule.ruleId)).not.toContain(http?.ruleId);
    expect(after.tags).toEqual(
      expect.arrayContaining([
        { key: 'Name', value: 'office' },
        { key: 'cost', value: '7' },
      ]),
    );
    expect(after.tags).toHaveLength(2);
  });

  it('should preview a CIDR block in the form that EC2 stores', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
    });
    const ipv4Blocks = ['10.50.0.7/16', '10.0.0.1/32'];
    const ipv6Blocks = ['2001:DB8::1/64', '2001:0db8:0:0:1:0:0:1/128', '::ffff:1.2.3.4/128'];
    const ports = { ipProtocol: 'tcp', fromPort: 22, toPort: 22 };

    // Act
    const response = await send(`/${groupId}/rule-changes`, 'POST', {
      direction: 'inbound',
      loaded: [],
      rules: [
        ...ipv4Blocks.map((cidrIpv4) => ({ ...ports, cidrIpv4 })),
        ...ipv6Blocks.map((cidrIpv6) => ({ ...ports, cidrIpv6 })),
      ],
    });

    // Assert
    expect(response.status).toBe(200);
    const { ruleChanges } = (await response.json()) as { ruleChanges: RuleChangesPreview };
    await getSeedClient().send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: groupId,
        IpPermissions: [
          {
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            IpRanges: ipv4Blocks.map((CidrIp) => ({ CidrIp })),
            Ipv6Ranges: ipv6Blocks.map((CidrIpv6) => ({ CidrIpv6 })),
          },
        ],
      }),
    );
    const sourcesOf = (rules: SecurityGroupRuleSummary[]) =>
      rules.map((rule) => rule.cidrIpv4 ?? rule.cidrIpv6).sort();
    const { inboundRules } = await getGroup(groupId);
    expect(sourcesOf(ruleChanges.added)).toEqual(sourcesOf(inboundRules));
  });

  it('should leave the rules and tags as they were when EC2 refuses a part of the save', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
      inboundRules: [
        { ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' },
        { ipProtocol: 'tcp', fromPort: 80, toPort: 80, cidrIpv4: '10.0.0.0/8' },
      ],
      tags: [{ key: 'team', value: 'web' }],
    });
    const before = await getGroup(groupId);
    const [ssh] = before.inboundRules;

    // Act
    const saved = await send(`/${groupId}/inbound-rules`, 'PUT', {
      loaded: before.inboundRules,
      rules: [
        { ...ruleInputOf(ssh), fromPort: 2222, toPort: 2222 },
        { ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv4: '10.0.0.300/8' },
      ],
    });
    const tagged = await putTags(groupId, {
      loaded: before.tags,
      tags: [{ key: 'aws:team', value: 'web' }],
    });

    // Assert
    expect([saved.status, tagged.status]).toEqual([HTTP_BAD_REQUEST, HTTP_BAD_REQUEST]);
    const after = await getGroup(groupId);
    expect(after.inboundRules).toEqual(before.inboundRules);
    expect(after.tags).toEqual(before.tags);
  });

  it('should list a launch template and a referencing group as related resources', async () => {
    // Arrange
    const description = 'Playground live test';
    const groupId = await createGroup({ groupName: uniqueName(NAME_PREFIX), description });
    const referencingName = uniqueName(NAME_PREFIX);
    const referencingId = await createGroup({
      groupName: referencingName,
      description,
      outboundRules: [{ ipProtocol: 'tcp', fromPort: 80, toPort: 80, referencedGroupId: groupId }],
    });
    const templateName = uniqueName(NAME_PREFIX);
    const { LaunchTemplate } = await getSeedClient().send(
      new CreateLaunchTemplateCommand({
        LaunchTemplateName: templateName,
        LaunchTemplateData: { SecurityGroupIds: [groupId] },
      }),
    );

    // Act
    const response = await send(`/${groupId}/related-resources`, 'GET');
    await getSeedClient().send(
      new DeleteLaunchTemplateCommand({ LaunchTemplateName: templateName }),
    );
    await send(`/${referencingId}`, 'DELETE');

    // Assert
    const { relatedResources } = (await response.json()) as { relatedResources: RelatedResource[] };
    expect(relatedResources).toEqual([
      { type: 'launch-template', id: LaunchTemplate?.LaunchTemplateId, name: templateName },
      { type: 'security-group', id: referencingId, name: referencingName },
    ]);
  });

  it('should list a DB cluster and an ECS service as related resources', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const groupId = await createGroup({ groupName: name, description: 'Playground live test' });
    const { vpcId } = await getGroup(groupId);
    const { Subnets = [] } = await getSeedClient().send(
      new DescribeSubnetsCommand({ Filters: [{ Name: 'vpc-id', Values: [vpcId ?? ''] }] }),
    );
    const subnets = Subnets.slice(0, 1).map((subnet) => subnet.SubnetId ?? '');
    const ecs = getEcsClient();
    await ecs.send(new CreateClusterCommand({ clusterName: name }));
    const { taskDefinition } = await ecs.send(
      new RegisterTaskDefinitionCommand({
        family: name,
        networkMode: 'awsvpc',
        requiresCompatibilities: ['FARGATE'],
        cpu: '256',
        memory: '512',
        containerDefinitions: [{ name: 'web', image: 'busybox' }],
      }),
    );

    try {
      await ecs.send(
        new CreateServiceCommand({
          cluster: name,
          serviceName: name,
          taskDefinition: name,
          desiredCount: 0,
          launchType: 'FARGATE',
          networkConfiguration: { awsvpcConfiguration: { subnets, securityGroups: [groupId] } },
        }),
      );
      await getRdsClient().send(
        new CreateDBClusterCommand({
          DBClusterIdentifier: name,
          Engine: 'aurora-postgresql',
          MasterUsername: 'dbadmin',
          ManageMasterUserPassword: true,
          VpcSecurityGroupIds: [groupId],
        }),
      );

      // Act
      const response = await send(`/${groupId}/related-resources`, 'GET');

      // Assert
      expect(await response.json()).toEqual({
        relatedResources: [
          { type: 'db-cluster', id: name, name },
          { type: 'ecs-service', id: `${name}/${name}`, name },
        ],
      });
    } finally {
      const cleanUps = [
        () => ecs.send(new DeleteServiceCommand({ cluster: name, service: name, force: true })),
        () => ecs.send(new DeleteClusterCommand({ cluster: name })),
        () =>
          ecs.send(
            new DeregisterTaskDefinitionCommand({
              taskDefinition: taskDefinition?.taskDefinitionArn,
            }),
          ),
        () =>
          getRdsClient().send(
            new DeleteDBClusterCommand({ DBClusterIdentifier: name, SkipFinalSnapshot: true }),
          ),
      ];
      for (const cleanUp of cleanUps) await cleanUp().catch(() => undefined);
    }
  });

  it('should delete the new group again when a rule is refused', async () => {
    // Arrange
    const groupName = uniqueName(NAME_PREFIX);

    // Act
    const response = await send('', 'POST', {
      groupName,
      description: 'Playground live test',
      inboundRules: [{ ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0' }],
    });

    // Assert
    expect(response.status).toBe(400);
    const left = await getSeedClient().send(
      new DescribeSecurityGroupsCommand({ Filters: [{ Name: 'group-name', Values: [groupName] }] }),
    );
    expect(left.SecurityGroups ?? []).toEqual([]);
  });

  it('should delete a group and then answer 404 for it', async () => {
    // Arrange
    const groupId = await createGroup({
      groupName: uniqueName(NAME_PREFIX),
      description: 'Playground live test',
    });

    // Act
    const response = await send(`/${groupId}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    createdGroupIds.delete(groupId);
    expect((await send(`/${groupId}`, 'GET')).status).toBe(404);
  });

  it('should list the managed prefix lists', async () => {
    // Act
    const response = await send('/prefix-lists', 'GET');

    // Assert
    expect(response.status).toBe(200);
    const { prefixLists } = (await response.json()) as { prefixLists: PrefixListSummary[] };
    expect(prefixLists.length).toBeGreaterThan(0);
    expect(prefixLists[0]?.prefixListId).toMatch(/^pl-/);
  });
});
