import { DescribeInstancesCommand, DescribeVpcsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { serviceModules } from '../index.js';
import type { ServiceContext } from '../service-module.js';
import { ec2Module } from './index.js';
import { EC2_AREAS } from './routes.js';

const ec2Mock = mockClient(EC2Client);

/** A factory whose clients need no emulator session; aws-sdk-client-mock answers instead. */
function createStubContext(): { context: ServiceContext; providerKeys: string[] } {
  const providerKeys: string[] = [];
  const clients = {
    provider: <Client>(key: string, create: (baseConfig: BaseClientConfig) => Client) => {
      providerKeys.push(key);
      const client = create({ region: 'us-east-1' } as BaseClientConfig);
      return () => client;
    },
  };
  return {
    context: { clients: clients as unknown as ClientFactory, config: loadConfig() },
    providerKeys,
  };
}

function reservation(...states: string[]) {
  return {
    Instances: states.map((state, index) => ({
      InstanceId: `i-${state}-${index}`,
      State: { Name: state as 'running' },
    })),
  };
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('ec2Module', () => {
  it('should register its clients under keys no other module uses', () => {
    // Arrange
    const config = loadConfig();
    const clients = new ClientFactory(config, new EmulatorConnection(config));

    // Act
    const createAll = () => serviceModules.map((module) => module.create({ clients, config }));

    // Assert
    expect(createAll).not.toThrow();
    const { context, providerKeys } = createStubContext();
    ec2Module.create(context);
    expect(providerKeys).toEqual([
      'ec2',
      'ec2-elbv2',
      'ec2-elb',
      'ec2-autoscaling',
      'ec2-iam',
      'ec2-cloudwatch',
      'ec2-rds',
      'ec2-lambda',
      'ec2-ecs',
      'ec2-acm',
      'ec2-sns',
      'ec2-wafv2',
      'ec2-s3',
      'ec2-rbin',
    ]);
  });

  it('should count the instances that are not terminated across every page', async () => {
    // Arrange
    ec2Mock
      .on(DescribeInstancesCommand)
      .resolvesOnce({
        Reservations: [reservation('running', 'terminated'), reservation('stopped')],
        NextToken: 'page-2',
      })
      .resolvesOnce({ Reservations: [reservation('pending', 'terminated', 'shutting-down')] });
    const instance = ec2Module.create(createStubContext().context);

    // Act
    const count = await instance.countResources();

    // Assert
    expect(count).toBe(4);
  });

  it('should mount every area router under its own segment', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [] });
    const instance = ec2Module.create(createStubContext().context);

    // Act
    const response = await instance.routes.request('/network/vpcs');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ vpcs: [] });
    expect(EC2_AREAS).toEqual(
      expect.arrayContaining(['network', 'tags', 'instance-types', 'instances', 'launch']),
    );
    expect(new Set(EC2_AREAS).size).toBe(EC2_AREAS.length);
  });
});
