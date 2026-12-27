import { DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import {
  CreateDBInstanceCommand,
  DeleteDBClusterParameterGroupCommand,
  DeleteDBInstanceCommand,
  DeleteDBParameterGroupCommand,
  DeleteDBSubnetGroupCommand,
  DeleteOptionGroupCommand,
  ModifyOptionGroupCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
  waitUntilDBInstanceDeleted,
} from '@aws-sdk/client-rds';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AvailableOptionDto, OptionGroupDto } from './option-groups-service.js';
import type { ParameterDto, ParameterGroupDto } from './parameter-groups-service.js';
import type { SubnetGroupDto } from './subnet-groups-service.js';

const NAME_PREFIX = 'lc-rds-groups';
const WAIT_SECONDS = 20;
// The emulator's served MySQL 8.0 release and its parameter group family and option group
const MYSQL_VERSION = '8.0.40';
const MYSQL_FAMILY = 'mysql8.0';
const MYSQL_MAJOR = '8.0';
const AUDIT_OPTION = 'MARIADB_AUDIT_PLUGIN';

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-groups-live-test', (baseConfig) => new RDSClient(baseConfig));
const ec2 = clients.provider('rds-groups-live-test-ec2', (baseConfig) => new EC2Client(baseConfig));
const app = liveApp();

const created = {
  instances: [] as string[],
  subnetGroups: [] as string[],
  parameterGroups: [] as string[],
  clusterParameterGroups: [] as string[],
  optionGroups: [] as string[],
};

function path(prefix: string, name: string, suffix = ''): string {
  return `/api/rds/${prefix}/${encodeURIComponent(name)}${suffix}`;
}

function send(target: string, method: string, body?: unknown) {
  return app.request(target, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(target: string): Promise<Body> {
  const response = await app.request(target);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

// The subnets of the default VPC, one per Availability Zone. RDS's own "default" subnet group is
// no source: on a fresh emulator it names a VPC that EC2 doesn't have, with no subnets.
async function defaultSubnetIds(): Promise<string[]> {
  const { Subnets: subnets = [] } = await ec2().send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  return subnets
    .toSorted((first, second) =>
      (first.AvailabilityZone ?? '').localeCompare(second.AvailabilityZone ?? ''),
    )
    .flatMap((subnet) => (subnet.SubnetId ? [subnet.SubnetId] : []));
}

async function createSubnetGroup(subnetIds: string[]): Promise<string> {
  const name = uniqueName(`${NAME_PREFIX}-sng`);
  const response = await send('/api/rds/subnet-groups', 'POST', {
    name,
    description: 'Playground groups live test',
    subnetIds,
  });
  expect(response.status).toBe(201);
  created.subnetGroups.push(name);
  return name;
}

async function createParameterGroup(
  prefix: 'parameter-groups' | 'cluster-parameter-groups',
  family: string,
): Promise<string> {
  const name = uniqueName(`${NAME_PREFIX}-${prefix === 'parameter-groups' ? 'pg' : 'cpg'}`);
  const response = await send(`/api/rds/${prefix}`, 'POST', {
    name,
    family,
    description: 'Playground groups live test',
  });
  expect(response.status).toBe(201);
  (prefix === 'parameter-groups' ? created.parameterGroups : created.clusterParameterGroups).push(
    name,
  );
  return name;
}

async function createOptionGroup(): Promise<string> {
  const name = uniqueName(`${NAME_PREFIX}-og`);
  const response = await send('/api/rds/option-groups', 'POST', {
    name,
    description: 'Playground groups live test',
    engine: 'mysql',
    majorEngineVersion: MYSQL_MAJOR,
  });
  expect(response.status).toBe(201);
  created.optionGroups.push(name);
  return name;
}

async function userParameters(prefix: string, name: string): Promise<Record<string, string>> {
  const { parameters } = await readJson<{ parameters: ParameterDto[] }>(
    path(prefix, name, '/parameters'),
  );
  return Object.fromEntries(
    parameters
      .filter((parameter) => parameter.source === 'user')
      .map((parameter) => [parameter.name, parameter.value ?? '']),
  );
}

afterAll(async () => {
  const ignore = () => undefined;
  for (const id of created.instances) {
    await rds()
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: id,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(ignore);
    await waitUntilDBInstanceDeleted(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: id },
    ).catch(ignore);
  }
  for (const name of created.subnetGroups) {
    await rds()
      .send(new DeleteDBSubnetGroupCommand({ DBSubnetGroupName: name }))
      .catch(ignore);
  }
  for (const name of created.parameterGroups) {
    await rds()
      .send(new DeleteDBParameterGroupCommand({ DBParameterGroupName: name }))
      .catch(ignore);
  }
  for (const name of created.clusterParameterGroups) {
    await rds()
      .send(new DeleteDBClusterParameterGroupCommand({ DBClusterParameterGroupName: name }))
      .catch(ignore);
  }
  for (const name of created.optionGroups) {
    await rds()
      .send(new DeleteOptionGroupCommand({ OptionGroupName: name }))
      .catch(ignore);
  }
});

describeLive('RDS groups routes (live)', () => {
  it('should create, list, modify and delete a DB subnet group', async () => {
    // Arrange
    const subnetIds = await defaultSubnetIds();
    expect(subnetIds.length).toBeGreaterThanOrEqual(2);

    // Act
    const name = await createSubnetGroup(subnetIds.slice(0, 2));
    const patch = await send(path('subnet-groups', name), 'PATCH', {
      description: 'Changed',
      subnetIds,
    });
    const { subnetGroups } = await readJson<{ subnetGroups: SubnetGroupDto[] }>(
      '/api/rds/subnet-groups',
    );
    const deleted = await send(path('subnet-groups', name), 'DELETE');
    const afterDelete = await app.request(path('subnet-groups', name));

    // Assert
    expect(patch.status).toBe(200);
    const listed = subnetGroups.find((group) => group.name === name);
    expect(listed).toMatchObject({ description: 'Changed', status: 'Complete' });
    expect(listed?.subnets).toHaveLength(subnetIds.length);
    // Listed, but its subnets are the emulator's: none on a fresh emulator, unlike in AWS
    expect(subnetGroups.map((group) => group.name)).toContain('default');
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should keep a subnet that was added to a group since its form was opened', async () => {
    // Arrange
    const [first = '', second = '', third = ''] = await defaultSubnetIds();
    const name = await createSubnetGroup([first, second]);
    const loaded = { description: 'Before', subnetIds: [first, second] };
    await send(path('subnet-groups', name), 'PATCH', {
      description: 'Before',
      subnetIds: [first, second, third],
    });

    // Act
    const response = await send(path('subnet-groups', name), 'PATCH', {
      ...loaded,
      description: 'Changed',
      loaded,
    });

    // Assert
    expect(response.status).toBe(200);
    const { subnetGroup } = await readJson<{ subnetGroup: SubnetGroupDto }>(
      path('subnet-groups', name),
    );
    expect(subnetGroup.description).toBe('Changed');
    expect(subnetGroup.subnets.map((subnet) => subnet.id).sort()).toEqual(
      [first, second, third].sort(),
    );
    await send(path('subnet-groups', name), 'DELETE');
  });

  it('should refuse a subnet group that covers one Availability Zone', async () => {
    const [firstSubnet] = await defaultSubnetIds();

    const response = await send('/api/rds/subnet-groups', 'POST', {
      name: uniqueName(`${NAME_PREFIX}-one-az`),
      description: 'One zone',
      subnetIds: [firstSubnet],
    });

    expect(response.status).toBe(400);
    const { error } = (await response.json()) as { error: { code: string } };
    expect(error.code).toBe('DBSubnetGroupDoesNotCoverEnoughAZs');
  });

  it('should modify, reset, copy and delete a DB parameter group', async () => {
    // Arrange
    const name = await createParameterGroup('parameter-groups', MYSQL_FAMILY);
    const { parameters } = await readJson<{ parameters: ParameterDto[] }>(
      path('parameter-groups', name, '/parameters'),
    );
    const staticParameter = parameters.find(
      (parameter) =>
        parameter.applyType === 'static' &&
        parameter.isModifiable &&
        parameter.dataType === 'integer',
    );
    expect(staticParameter).toBeDefined();

    // Act
    const modified = await send(path('parameter-groups', name, '/parameters'), 'PATCH', {
      parameters: [
        { name: 'max_connections', value: '150', applyMethod: 'immediate' },
        { name: staticParameter?.name, value: '2', applyMethod: 'pending-reboot' },
      ],
    });
    const afterModify = await userParameters('parameter-groups', name);
    const staticImmediate = await send(path('parameter-groups', name, '/parameters'), 'PATCH', {
      parameters: [{ name: staticParameter?.name, value: '3', applyMethod: 'immediate' }],
    });
    const reset = await send(path('parameter-groups', name, '/reset'), 'POST', {
      parameterNames: ['max_connections'],
    });
    const afterReset = await userParameters('parameter-groups', name);
    const copyName = uniqueName(`${NAME_PREFIX}-pg-copy`);
    const copy = await send(path('parameter-groups', name, '/copy'), 'POST', {
      name: copyName,
      description: 'Copy',
    });
    created.parameterGroups.push(copyName);
    const copied = await userParameters('parameter-groups', copyName);
    const deleteCopy = await send(path('parameter-groups', copyName), 'DELETE');

    // Assert
    expect(parameters.length).toBeGreaterThan(0);
    expect(modified.status).toBe(204);
    expect(afterModify).toMatchObject({ max_connections: '150' });
    expect(afterModify[staticParameter?.name ?? '']).toBe('2');
    expect(staticImmediate.status).toBe(400);
    expect(reset.status).toBe(204);
    expect(afterReset).not.toHaveProperty('max_connections');
    expect(copy.status).toBe(201);
    expect(copied[staticParameter?.name ?? '']).toBe('2');
    expect(deleteCopy.status).toBe(204);
  });

  it('should list the default groups and refuse to modify one', async () => {
    const { parameterGroups } = await readJson<{ parameterGroups: ParameterGroupDto[] }>(
      '/api/rds/parameter-groups',
    );

    const response = await send(
      path('parameter-groups', 'default.mysql8.0', '/parameters'),
      'PATCH',
      {
        parameters: [{ name: 'max_connections', value: '150', applyMethod: 'immediate' }],
      },
    );

    const defaults = parameterGroups.filter((group) => group.isDefault);
    expect(defaults.map((group) => group.name)).toContain('default.mysql8.0');
    expect(defaults.some((group) => group.family.startsWith('docdb'))).toBe(false);
    expect(response.status).toBe(400);
    const { error } = (await response.json()) as { error: { message: string } };
    expect(error.message).toBe('Cannot modify a default parameter group.');
  });

  it('should modify, reset and copy a DB cluster parameter group', async () => {
    // Arrange
    const name = await createParameterGroup('cluster-parameter-groups', 'aurora-mysql8.0');
    const { parameters } = await readJson<{ parameters: ParameterDto[] }>(
      path('cluster-parameter-groups', name, '/parameters'),
    );
    const parameter = parameters.find(
      (candidate) => candidate.applyType === 'dynamic' && candidate.dataType === 'boolean',
    );
    expect(parameter).toBeDefined();

    // Act
    const modified = await send(path('cluster-parameter-groups', name, '/parameters'), 'PATCH', {
      parameters: [{ name: parameter?.name, value: '1', applyMethod: 'immediate' }],
    });
    const afterModify = await userParameters('cluster-parameter-groups', name);
    const reset = await send(path('cluster-parameter-groups', name, '/reset'), 'POST', {
      parameterNames: [parameter?.name],
    });
    const afterReset = await userParameters('cluster-parameter-groups', name);
    const copyName = uniqueName(`${NAME_PREFIX}-cpg-copy`);
    const copy = await send(path('cluster-parameter-groups', name, '/copy'), 'POST', {
      name: copyName,
      description: 'Copy',
    });
    created.clusterParameterGroups.push(copyName);
    const { parameterGroup } = await readJson<{ parameterGroup: ParameterGroupDto }>(
      path('cluster-parameter-groups', copyName),
    );

    // Assert
    expect(modified.status).toBe(204);
    expect(afterModify[parameter?.name ?? '']).toBe('1');
    expect(reset.status).toBe(204);
    expect(afterReset).toEqual({});
    expect(copy.status).toBe(201);
    expect(parameterGroup).toMatchObject({ kind: 'cluster', family: 'aurora-mysql8.0' });
  });

  it('should create an option group, remove its option and copy a default group', async () => {
    // Arrange
    const name = await createOptionGroup();
    await rds().send(
      new ModifyOptionGroupCommand({
        OptionGroupName: name,
        OptionsToInclude: [{ OptionName: AUDIT_OPTION }],
        ApplyImmediately: true,
      }),
    );

    // Act
    const withOption = await readJson<{ optionGroup: OptionGroupDto }>(path('option-groups', name));
    const removed = await send(path('option-groups', name, '/remove-options'), 'POST', {
      optionNames: [AUDIT_OPTION],
      applyImmediately: true,
    });
    const copyName = uniqueName(`${NAME_PREFIX}-og-copy`);
    const copy = await send(path('option-groups', 'default:mysql-8-0', '/copy'), 'POST', {
      name: copyName,
      description: 'Copy of the default',
    });
    created.optionGroups.push(copyName);
    const { optionGroups } = await readJson<{ optionGroups: OptionGroupDto[] }>(
      '/api/rds/option-groups',
    );

    // Assert
    expect(withOption.optionGroup.options.map((option) => option.name)).toEqual([AUDIT_OPTION]);
    expect(withOption.optionGroup.options[0]?.settings.length).toBeGreaterThan(0);
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as { optionGroup: OptionGroupDto }).optionGroup.options).toEqual(
      [],
    );
    expect(copy.status).toBe(201);
    const listedCopy = optionGroups.find((group) => group.name === copyName);
    expect(listedCopy).toMatchObject({ copiedFrom: 'default:mysql-8-0', isDefault: false });
    expect(optionGroups.some((group) => group.engine === 'oracle-ee')).toBe(false);
  });

  it('should add an option with a port and change its values one by one', async () => {
    // Arrange
    const name = await createOptionGroup();
    const memcached = path('option-groups', name, '/options/MEMCACHED');
    const { availableOptions } = await readJson<{ availableOptions: AvailableOptionDto[] }>(
      path('option-groups', name, '/available-options'),
    );
    const offered = availableOptions.find((option) => option.name === 'MEMCACHED');
    const [firstSetting, secondSetting] = ['INNODB_API_ENABLE_MDL', 'INNODB_API_TRX_LEVEL'];

    // Act
    const added = await send(path('option-groups', name, '/options'), 'POST', {
      name: 'MEMCACHED',
      port: offered?.defaultPort,
      settings: { [firstSetting]: '1' },
      applyImmediately: true,
    });
    const again = await send(path('option-groups', name, '/options'), 'POST', {
      name: 'MEMCACHED',
      port: 11300,
      applyImmediately: true,
    });
    const modified = await send(memcached, 'PATCH', {
      settings: { [secondSetting]: '3' },
      securityGroupIds: ['sg-0123456789abcdef0'],
      loaded: { settings: { [secondSetting]: '0' }, securityGroupIds: [] },
      applyImmediately: false,
    });
    const refused = await send(memcached, 'PATCH', {
      settings: { [secondSetting]: '1' },
      loaded: { settings: { [secondSetting]: '0' } },
      applyImmediately: false,
    });
    const cleared = await send(memcached, 'PATCH', {
      securityGroupIds: [],
      loaded: { securityGroupIds: ['sg-0123456789abcdef0'] },
      applyImmediately: false,
    });
    const { optionGroup } = await readJson<{ optionGroup: OptionGroupDto }>(
      path('option-groups', name),
    );

    // Assert
    expect(offered).toMatchObject({ requiresPort: true, defaultPort: 11211 });
    expect([added.status, again.status, modified.status]).toEqual([201, 409, 200]);
    expect([refused.status, cleared.status]).toEqual([409, 200]);
    const [changed] = ((await modified.json()) as { optionGroup: OptionGroupDto }).optionGroup
      .options;
    expect(changed?.securityGroupIds).toEqual(['sg-0123456789abcdef0']);
    const [option] = optionGroup.options;
    expect(option).toMatchObject({ port: 11211, securityGroupIds: [] });
    expect(option?.settings.filter((setting) => setting.value !== setting.defaultValue)).toEqual([
      expect.objectContaining({ name: firstSetting, value: '1' }),
      expect.objectContaining({ name: secondSetting, value: '3' }),
    ]);
  });

  it('should keep tags on parameter and option groups, but not on a default group', async () => {
    const names = {
      'parameter-groups': await createParameterGroup('parameter-groups', MYSQL_FAMILY),
      'cluster-parameter-groups': await createParameterGroup(
        'cluster-parameter-groups',
        'aurora-mysql8.0',
      ),
      'option-groups': await createOptionGroup(),
    };
    const tags = [{ key: 'team', value: 'data' }];

    for (const [prefix, name] of Object.entries(names)) {
      const body = await readJson<{
        parameterGroup?: ParameterGroupDto;
        optionGroup?: OptionGroupDto;
      }>(path(prefix, name));
      const resourceArn = (body.parameterGroup ?? body.optionGroup)?.arn ?? '';

      const saved = await send('/api/rds/tags', 'PUT', { resourceArn, tags, loaded: [] });

      expect(saved.status).toBe(204);
      expect(
        await readJson(`/api/rds/tags?resourceArn=${encodeURIComponent(resourceArn)}`),
      ).toEqual({ tags });
    }

    const { parameterGroup } = await readJson<{ parameterGroup: ParameterGroupDto }>(
      path('parameter-groups', `default.${MYSQL_FAMILY}`),
    );
    const refused = await app.request(
      `/api/rds/tags?resourceArn=${encodeURIComponent(parameterGroup.arn)}`,
    );
    expect(refused.status).toBe(404);
  });

  it('should answer 409 when a database still uses the groups', async () => {
    // Arrange
    const subnetGroupName = await createSubnetGroup(await defaultSubnetIds());
    const parameterGroupName = await createParameterGroup('parameter-groups', MYSQL_FAMILY);
    const optionGroupName = await createOptionGroup();
    const instanceId = uniqueName(`${NAME_PREFIX}-db`);
    await rds().send(
      new CreateDBInstanceCommand({
        DBInstanceIdentifier: instanceId,
        Engine: 'mysql',
        EngineVersion: MYSQL_VERSION,
        DBInstanceClass: 'db.t3.micro',
        AllocatedStorage: 20,
        MasterUsername: 'admin',
        MasterUserPassword: 'LcTest-Pass1',
        DBSubnetGroupName: subnetGroupName,
        DBParameterGroupName: parameterGroupName,
        OptionGroupName: optionGroupName,
      }),
    );
    created.instances.push(instanceId);
    await waitUntilDBInstanceAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: instanceId },
    );

    // Act
    const subnetGroup = await send(path('subnet-groups', subnetGroupName), 'DELETE');
    const parameterGroup = await send(path('parameter-groups', parameterGroupName), 'DELETE');
    const optionGroup = await send(path('option-groups', optionGroupName), 'DELETE');

    // Assert
    expect([subnetGroup.status, parameterGroup.status, optionGroup.status]).toEqual([
      409, 409, 409,
    ]);
  });
});
