import {
  CopyDBClusterParameterGroupCommand,
  CreateDBSubnetGroupCommand,
  DeleteDBSubnetGroupCommand,
  DeleteOptionGroupCommand,
  DescribeDBClusterParametersCommand,
  DescribeDBParameterGroupsCommand,
  DescribeDBSubnetGroupsCommand,
  DescribeOptionGroupOptionsCommand,
  DescribeOptionGroupsCommand,
  ModifyDBParameterGroupCommand,
  ModifyDBSubnetGroupCommand,
  ModifyOptionGroupCommand,
  RDSClient,
  ResetDBParameterGroupCommand,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createGroupsRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const VPC_ID = 'vpc-00000000000000001';
const SUBNET_A = 'subnet-00000000000000007';
const SUBNET_B = 'subnet-00000000000000009';
const PARAMETERS_PER_MODIFY = 20;

function routes() {
  return withApiErrors(createGroupsRoutes(createTestRdsContext()));
}

/** An option group for MySQL 8.0 with the option MEMCACHED. */
function mockStoredOption(): void {
  const group = {
    OptionGroupName: 'lc-og',
    EngineName: 'mysql',
    MajorEngineVersion: '8.0',
    Options: [
      {
        OptionName: 'MEMCACHED',
        Port: 11211,
        VpcSecurityGroupMemberships: ['sg-1', 'sg-2', 'sg-3'].map((VpcSecurityGroupId) => ({
          VpcSecurityGroupId,
        })),
        OptionSettings: [{ Name: 'MDL', Value: '0' }],
      },
    ],
  };
  rdsMock.on(DescribeOptionGroupsCommand).resolves({ OptionGroupsList: [group] });
  rdsMock.on(ModifyOptionGroupCommand).resolves({ OptionGroup: group });
}

function modifyInputs() {
  return rdsMock.commandCalls(ModifyOptionGroupCommand).map((call) => call.args[0].input);
}

function subnet(id: string, zone: string) {
  return { SubnetIdentifier: id, SubnetAvailabilityZone: { Name: zone }, SubnetStatus: 'Active' };
}

describe('RDS groups routes', () => {
  beforeEach(() => {
    rdsMock.reset();
  });

  describe('subnet groups', () => {
    it('should list the groups and read the default group by name', async () => {
      // Arrange
      rdsMock
        .on(DescribeDBSubnetGroupsCommand, { DBSubnetGroupName: undefined })
        .resolves({
          DBSubnetGroups: [
            { DBSubnetGroupName: 'default', VpcId: 'vpc-random', Subnets: [] },
            {
              DBSubnetGroupName: 'lc-rds-groups-a',
              DBSubnetGroupDescription: 'Mine',
              VpcId: VPC_ID,
              SubnetGroupStatus: 'Complete',
              Subnets: [subnet(SUBNET_A, 'us-east-1a')],
            },
          ],
        })
        .on(DescribeDBSubnetGroupsCommand, { DBSubnetGroupName: 'default' })
        .resolves({
          DBSubnetGroups: [
            {
              DBSubnetGroupName: 'default',
              VpcId: VPC_ID,
              Subnets: [subnet(SUBNET_A, 'us-east-1a'), subnet(SUBNET_B, 'us-east-1b')],
            },
          ],
        });

      // Act
      const response = await callRoute(routes(), '/subnet-groups');

      // Assert
      expect(response.status).toBe(200);
      const groups = response.body?.subnetGroups as { name: string; vpcId: string }[];
      expect(groups).toEqual([
        expect.objectContaining({ name: 'default', vpcId: VPC_ID }),
        expect.objectContaining({
          name: 'lc-rds-groups-a',
          description: 'Mine',
          status: 'Complete',
          subnets: [{ id: SUBNET_A, availabilityZone: 'us-east-1a', status: 'Active' }],
        }),
      ]);
    });

    it('should create a group with its description and subnets', async () => {
      rdsMock.on(CreateDBSubnetGroupCommand).resolves({
        DBSubnetGroup: { DBSubnetGroupName: 'lc-rds-groups-b', VpcId: VPC_ID },
      });

      const response = await callRoute(routes(), '/subnet-groups', 'POST', {
        name: 'lc-rds-groups-b',
        description: ' For tests ',
        subnetIds: [SUBNET_A, SUBNET_B],
      });

      expect(response.status).toBe(201);
      expect(rdsMock.commandCalls(CreateDBSubnetGroupCommand)[0]?.args[0].input).toEqual({
        DBSubnetGroupName: 'lc-rds-groups-b',
        DBSubnetGroupDescription: 'For tests',
        SubnetIds: [SUBNET_A, SUBNET_B],
      });
    });

    it('should refuse a name with characters the console does not allow', async () => {
      const response = await callRoute(routes(), '/subnet-groups', 'POST', {
        name: 'bad/name',
        description: 'x',
        subnetIds: [SUBNET_A],
      });

      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(CreateDBSubnetGroupCommand)).toHaveLength(0);
    });

    it('should modify a group whose name holds a space', async () => {
      rdsMock.on(ModifyDBSubnetGroupCommand).resolves({
        DBSubnetGroup: { DBSubnetGroupName: 'my group', VpcId: VPC_ID },
      });

      const response = await callRoute(routes(), '/subnet-groups/my%20group', 'PATCH', {
        description: 'Changed',
        subnetIds: [SUBNET_A, SUBNET_B],
      });

      expect(response.status).toBe(200);
      expect(rdsMock.commandCalls(ModifyDBSubnetGroupCommand)[0]?.args[0].input).toMatchObject({
        DBSubnetGroupName: 'my group',
        DBSubnetGroupDescription: 'Changed',
      });
    });

    it('should keep a subnet and a description that changed since the form was opened', async () => {
      rdsMock.on(DescribeDBSubnetGroupsCommand).resolves({
        DBSubnetGroups: [
          {
            DBSubnetGroupName: 'lc-rds-groups-a',
            DBSubnetGroupDescription: 'Changed elsewhere',
            Subnets: [{ SubnetIdentifier: SUBNET_A }, { SubnetIdentifier: 'subnet-elsewhere' }],
          },
        ],
      });
      rdsMock.on(ModifyDBSubnetGroupCommand).resolves({ DBSubnetGroup: {} });

      const response = await callRoute(routes(), '/subnet-groups/lc-rds-groups-a', 'PATCH', {
        description: 'Before',
        subnetIds: [SUBNET_A, SUBNET_B],
        loaded: { description: 'Before', subnetIds: [SUBNET_A] },
      });

      expect(response.status).toBe(200);
      expect(rdsMock.commandCalls(ModifyDBSubnetGroupCommand)[0]?.args[0].input).toEqual({
        DBSubnetGroupName: 'lc-rds-groups-a',
        DBSubnetGroupDescription: 'Changed elsewhere',
        SubnetIds: [SUBNET_A, 'subnet-elsewhere', SUBNET_B],
      });
    });

    it('should answer 409 with the message for a group in use', async () => {
      rdsMock
        .on(DeleteDBSubnetGroupCommand)
        .rejects(rdsFault('InvalidDBSubnetGroupStateFault', 400, 'Still in use.'));

      const response = await callRoute(routes(), '/subnet-groups/lc-rds-groups-a', 'DELETE');

      expect(response.status).toBe(409);
      expect(response.body?.error).toEqual({
        code: 'InvalidDBSubnetGroupStateFault',
        message: 'Still in use.',
      });
    });

    it('should answer 404 for a missing group', async () => {
      rdsMock
        .on(DescribeDBSubnetGroupsCommand)
        .rejects(rdsFault('DBSubnetGroupNotFoundFault', 404, 'Not found.'));

      const response = await callRoute(routes(), '/subnet-groups/lc-rds-groups-nope');

      expect(response.status).toBe(404);
    });
  });

  describe('parameter groups', () => {
    it('should drop the default groups of families Playground does not offer', async () => {
      rdsMock.on(DescribeDBParameterGroupsCommand).resolves({
        DBParameterGroups: [
          { DBParameterGroupName: 'default.postgres16', DBParameterGroupFamily: 'postgres16' },
          { DBParameterGroupName: 'default.docdb5.0', DBParameterGroupFamily: 'docdb5.0' },
          { DBParameterGroupName: 'default.oracle-ee-19', DBParameterGroupFamily: 'oracle-ee-19' },
          {
            DBParameterGroupName: 'default.aurora-postgresql16-limitless',
            DBParameterGroupFamily: 'aurora-postgresql16-limitless',
          },
          { DBParameterGroupName: 'mine', DBParameterGroupFamily: 'oracle-ee-19' },
        ],
      });

      const response = await callRoute(routes(), '/parameter-groups');

      const groups = response.body?.parameterGroups as { name: string; isDefault: boolean }[];
      expect(groups.map((group) => [group.name, group.isDefault])).toEqual([
        ['default.postgres16', true],
        ['default.aurora-postgresql16-limitless', true],
        ['mine', false],
      ]);
    });

    it('should read every page of a cluster group parameters', async () => {
      rdsMock
        .on(DescribeDBClusterParametersCommand, { Marker: undefined })
        .resolves({ Parameters: [{ ParameterName: 'one', IsModifiable: true }], Marker: 'next' })
        .on(DescribeDBClusterParametersCommand, { Marker: 'next' })
        .resolves({ Parameters: [{ ParameterName: 'two', ApplyType: 'static' }] });

      const response = await callRoute(
        routes(),
        '/cluster-parameter-groups/lc-rds-groups-c/parameters',
      );

      expect(response.body?.parameters).toEqual([
        expect.objectContaining({ name: 'one', isModifiable: true, value: null }),
        expect.objectContaining({ name: 'two', applyType: 'static', isModifiable: false }),
      ]);
    });

    it('should send changes in batches of 20', async () => {
      rdsMock.on(ModifyDBParameterGroupCommand).resolves({});
      const parameters = Array.from({ length: PARAMETERS_PER_MODIFY + 1 }, (_, index) => ({
        name: `parameter_${index}`,
        value: '1',
        applyMethod: 'pending-reboot',
      }));

      const response = await callRoute(
        routes(),
        '/parameter-groups/lc-rds-groups-d/parameters',
        'PATCH',
        {
          parameters,
        },
      );

      expect(response.status).toBe(204);
      const calls = rdsMock.commandCalls(ModifyDBParameterGroupCommand);
      expect(calls.map((call) => call.args[0].input.Parameters?.length)).toEqual([
        PARAMETERS_PER_MODIFY,
        1,
      ]);
      expect(calls[0]?.args[0].input.Parameters?.[0]).toEqual({
        ParameterName: 'parameter_0',
        ParameterValue: '1',
        ApplyMethod: 'pending-reboot',
      });
    });

    it('should say how many parameters were saved when a later batch fails', async () => {
      rdsMock
        .on(ModifyDBParameterGroupCommand)
        .resolvesOnce({})
        .rejects(rdsFault('InvalidParameterValue', 400, 'Invalid parameter value.'));
      const parameters = Array.from({ length: PARAMETERS_PER_MODIFY + 1 }, (_, index) => ({
        name: `parameter_${index}`,
        value: '1',
        applyMethod: 'immediate',
      }));

      const response = await callRoute(
        routes(),
        '/parameter-groups/lc-rds-groups-d/parameters',
        'PATCH',
        { parameters },
      );

      expect(response.status).toBe(400);
      expect(response.body?.error).toMatchObject({
        message: expect.stringContaining(
          `${PARAMETERS_PER_MODIFY} of the ${PARAMETERS_PER_MODIFY + 1} parameters were saved.`,
        ),
      });
    });

    it('should pass the emulator refusal of a default group on as 400', async () => {
      rdsMock
        .on(ModifyDBParameterGroupCommand)
        .rejects(
          rdsFault('InvalidParameterValue', 400, 'Cannot modify a default parameter group.'),
        );

      const response = await callRoute(
        routes(),
        '/parameter-groups/default.postgres16/parameters',
        'PATCH',
        { parameters: [{ name: 'work_mem', value: '8192', applyMethod: 'immediate' }] },
      );

      expect(response.status).toBe(400);
      expect(response.body?.error).toMatchObject({
        message: 'Cannot modify a default parameter group.',
      });
    });

    it('should reset the named parameters, or all of them', async () => {
      rdsMock.on(ResetDBParameterGroupCommand).resolves({});

      await callRoute(routes(), '/parameter-groups/lc-rds-groups-d/reset', 'POST', {
        parameterNames: ['work_mem'],
      });
      await callRoute(routes(), '/parameter-groups/lc-rds-groups-d/reset', 'POST', {
        parameterNames: [],
      });

      const inputs = rdsMock
        .commandCalls(ResetDBParameterGroupCommand)
        .map((call) => call.args[0].input);
      expect(inputs).toEqual([
        {
          DBParameterGroupName: 'lc-rds-groups-d',
          ResetAllParameters: false,
          Parameters: [{ ParameterName: 'work_mem' }],
        },
        { DBParameterGroupName: 'lc-rds-groups-d', ResetAllParameters: true },
      ]);
    });

    it('should copy a cluster group under a new name', async () => {
      rdsMock.on(CopyDBClusterParameterGroupCommand).resolves({
        DBClusterParameterGroup: {
          DBClusterParameterGroupName: 'lc-rds-groups-copy',
          DBParameterGroupFamily: 'aurora-mysql8.0',
        },
      });

      const response = await callRoute(
        routes(),
        '/cluster-parameter-groups/lc-rds-groups-c/copy',
        'POST',
        {
          name: 'lc-rds-groups-copy',
          description: 'Copy',
        },
      );

      expect(response.status).toBe(201);
      expect(response.body?.parameterGroup).toMatchObject({
        name: 'lc-rds-groups-copy',
        kind: 'cluster',
        family: 'aurora-mysql8.0',
      });
    });

    it('should refuse a name with two hyphens in a row', async () => {
      const response = await callRoute(routes(), '/parameter-groups', 'POST', {
        name: 'lc--rds',
        family: 'postgres16',
        description: 'x',
      });

      expect(response.status).toBe(400);
    });
  });

  describe('option groups', () => {
    it('should list custom groups and the defaults of the served engines', async () => {
      rdsMock.on(DescribeOptionGroupsCommand).resolves({
        OptionGroupsList: [
          { OptionGroupName: 'default:mysql-8-0', EngineName: 'mysql', MajorEngineVersion: '8.0' },
          { OptionGroupName: 'default:oracle-ee-19', EngineName: 'oracle-ee' },
          {
            OptionGroupName: 'lc-rds-groups-og',
            EngineName: 'mysql',
            MajorEngineVersion: '8.0',
            Options: [
              {
                OptionName: 'MARIADB_AUDIT_PLUGIN',
                Persistent: false,
                Permanent: false,
                OptionSettings: [{ Name: 'SERVER_AUDIT_EVENTS', Value: 'CONNECT,QUERY' }],
              },
            ],
          },
        ],
      });

      const response = await callRoute(routes(), '/option-groups');

      const groups = response.body?.optionGroups as { name: string }[];
      expect(groups.map((group) => group.name)).toEqual(['default:mysql-8-0', 'lc-rds-groups-og']);
      expect(groups[1]).toMatchObject({
        isDefault: false,
        options: [
          {
            name: 'MARIADB_AUDIT_PLUGIN',
            settings: [{ name: 'SERVER_AUDIT_EVENTS', value: 'CONNECT,QUERY' }],
          },
        ],
      });
    });

    it('should list the options of the engine and major version of the group', async () => {
      // Arrange
      mockStoredOption();
      rdsMock.on(DescribeOptionGroupOptionsCommand).resolves({
        OptionGroupOptions: [
          {
            Name: 'MEMCACHED',
            PortRequired: true,
            DefaultPort: 11211,
            OptionGroupOptionSettings: [
              {
                SettingName: 'EVENTS',
                DefaultValue: 'CONNECT,QUERY',
                AllowedValues: 'CONNECT,QUERY,TABLE',
                IsModifiable: true,
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/option-groups/lc-og/available-options');

      // Assert
      expect(rdsMock.commandCalls(DescribeOptionGroupOptionsCommand)[0]?.args[0].input).toEqual({
        EngineName: 'mysql',
        MajorEngineVersion: '8.0',
        MaxRecords: 100,
      });
      expect(response.body?.availableOptions).toEqual([
        {
          name: 'MEMCACHED',
          description: null,
          persistent: false,
          permanent: false,
          requiresPort: true,
          defaultPort: 11211,
          settings: [
            {
              name: 'EVENTS',
              value: 'CONNECT,QUERY',
              defaultValue: 'CONNECT,QUERY',
              description: null,
              allowedValues: 'CONNECT,QUERY,TABLE',
              isModifiable: true,
              isCollection: true,
            },
          ],
        },
      ]);
    });

    it('should add an option with the values that the user set', async () => {
      mockStoredOption();

      const response = await callRoute(routes(), '/option-groups/lc-og/options', 'POST', {
        name: 'MARIADB_AUDIT_PLUGIN',
        settings: { SERVER_AUDIT_FILE_ROTATIONS: '20' },
        applyImmediately: false,
      });

      expect(response.status).toBe(201);
      expect(modifyInputs()).toEqual([
        {
          OptionGroupName: 'lc-og',
          OptionsToInclude: [
            {
              OptionName: 'MARIADB_AUDIT_PLUGIN',
              OptionSettings: [{ Name: 'SERVER_AUDIT_FILE_ROTATIONS', Value: '20' }],
            },
          ],
          ApplyImmediately: false,
        },
      ]);
    });

    it('should not change an option that somebody else added meanwhile', async () => {
      mockStoredOption();

      const response = await callRoute(routes(), '/option-groups/lc-og/options', 'POST', {
        name: 'MEMCACHED',
        port: 11300,
        applyImmediately: true,
      });

      expect(response.status).toBe(409);
      expect(response.body?.error).toMatchObject({ code: 'OptionAlreadyExistsFault' });
      expect(modifyInputs()).toEqual([]);
    });

    it('should apply only the changed security groups on top of the current ones', async () => {
      mockStoredOption();

      const response = await callRoute(
        routes(),
        '/option-groups/lc-og/options/MEMCACHED',
        'PATCH',
        {
          securityGroupIds: ['sg-1', 'sg-4'],
          loaded: { securityGroupIds: ['sg-1', 'sg-2'] },
          applyImmediately: false,
        },
      );

      expect(response.status).toBe(200);
      expect(modifyInputs()).toEqual([
        {
          OptionGroupName: 'lc-og',
          OptionsToInclude: [
            { OptionName: 'MEMCACHED', VpcSecurityGroupMemberships: ['sg-1', 'sg-3', 'sg-4'] },
          ],
          ApplyImmediately: false,
        },
      ]);
    });

    it.each([
      ['the port', { port: 11300, loaded: { port: 11000 } }],
      ['a setting', { settings: { MDL: '1' }, loaded: { settings: { MDL: '2' } } }],
    ])('should refuse a change of %s that was changed elsewhere too', async (_value, change) => {
      mockStoredOption();

      const response = await callRoute(
        routes(),
        '/option-groups/lc-og/options/MEMCACHED',
        'PATCH',
        { ...change, applyImmediately: true },
      );

      expect(response.status).toBe(409);
      expect(response.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
      expect(modifyInputs()).toEqual([]);
    });

    it('should not add back an option that was removed meanwhile', async () => {
      mockStoredOption();

      const response = await callRoute(routes(), '/option-groups/lc-og/options/GONE', 'PATCH', {
        port: 11300,
        applyImmediately: true,
      });

      expect(response.status).toBe(404);
      expect(response.body?.error).toMatchObject({
        message: 'The option group lc-og no longer has the option GONE.',
      });
      expect(modifyInputs()).toEqual([]);
    });

    it.each([
      ['a change without a value', { applyImmediately: true }],
      ['a port that RDS does not take', { port: 80, applyImmediately: true }],
    ])('should refuse %s', async (_reason, body) => {
      const response = await callRoute(
        routes(),
        '/option-groups/lc-og/options/MEMCACHED',
        'PATCH',
        body,
      );

      expect(response.status).toBe(400);
    });

    it('should remove options with ModifyOptionGroup', async () => {
      rdsMock.on(ModifyOptionGroupCommand).resolves({
        OptionGroup: { OptionGroupName: 'lc-rds-groups-og', Options: [] },
      });

      const response = await callRoute(
        routes(),
        '/option-groups/lc-rds-groups-og/remove-options',
        'POST',
        {
          optionNames: ['MARIADB_AUDIT_PLUGIN'],
          applyImmediately: true,
        },
      );

      expect(response.status).toBe(200);
      expect(rdsMock.commandCalls(ModifyOptionGroupCommand)[0]?.args[0].input).toEqual({
        OptionGroupName: 'lc-rds-groups-og',
        OptionsToRemove: ['MARIADB_AUDIT_PLUGIN'],
        ApplyImmediately: true,
      });
    });

    it('should read a default group whose name holds a colon', async () => {
      rdsMock.on(DescribeOptionGroupsCommand).resolves({
        OptionGroupsList: [{ OptionGroupName: 'default:mysql-8-0', EngineName: 'mysql' }],
      });

      const response = await callRoute(routes(), '/option-groups/default%3Amysql-8-0');

      expect(response.body?.optionGroup).toMatchObject({
        name: 'default:mysql-8-0',
        isDefault: true,
      });
      expect(rdsMock.commandCalls(DescribeOptionGroupsCommand)[0]?.args[0].input).toEqual({
        OptionGroupName: 'default:mysql-8-0',
      });
    });

    it('should answer 409 for a group in use', async () => {
      rdsMock
        .on(DeleteOptionGroupCommand)
        .rejects(rdsFault('InvalidOptionGroupStateFault', 400, 'In use.'));

      const response = await callRoute(routes(), '/option-groups/lc-rds-groups-og', 'DELETE');

      expect(response.status).toBe(409);
    });
  });
});
