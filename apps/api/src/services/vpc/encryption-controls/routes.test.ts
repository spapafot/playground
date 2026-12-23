import {
  CreateVpcEncryptionControlCommand,
  DeleteVpcEncryptionControlCommand,
  DescribeVpcEncryptionControlsCommand,
  EC2Client,
  GetVpcResourcesBlockingEncryptionEnforcementCommand,
  ModifyVpcEncryptionControlCommand,
  type VpcEncryptionControl,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createEncryptionControlsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const CONTROL_ID = 'vec-0abc';
const VPC_ID = 'vpc-0abc';
const CONTROL: VpcEncryptionControl = {
  VpcEncryptionControlId: CONTROL_ID,
  VpcId: VPC_ID,
  Mode: 'enforce',
  State: 'available',
  ResourceExclusions: {
    InternetGateway: { State: 'enabled' },
    NatGateway: { State: 'disabled' },
  },
  Tags: [{ Key: 'Name', Value: 'app-encryption' }],
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createEncryptionControlsRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/encryption-controls', () => {
  it('should list the controls of every page without the deleted ones', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcEncryptionControlsCommand)
      .resolvesOnce({ VpcEncryptionControls: [CONTROL], NextToken: 'next' })
      .resolvesOnce({
        VpcEncryptionControls: [{ VpcEncryptionControlId: 'vec-0old', State: 'deleted' }],
      });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toMatchObject({
      encryptionControls: [
        {
          encryptionControlId: CONTROL_ID,
          name: 'app-encryption',
          vpcId: VPC_ID,
          mode: 'enforce',
          state: 'available',
          stateMessage: null,
        },
      ],
    });
    expect(response.body).toHaveProperty('encryptionControls.length', 1);
  });

  it('should answer a control with the state of every exclusion', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({ VpcEncryptionControls: [CONTROL] });

    // Act
    const response = await call(`/${CONTROL_ID}`);

    // Assert
    const { encryptionControl } = response.body as {
      encryptionControl: { exclusions: unknown[] };
    };
    expect(encryptionControl.exclusions).toHaveLength(10);
    expect(encryptionControl.exclusions).toEqual(
      expect.arrayContaining([
        { type: 'internet-gateway', state: 'enabled' },
        { type: 'nat-gateway', state: 'disabled' },
        { type: 'api-gateway', state: null },
      ]),
    );
  });

  it('should answer 404 for a control that is not there', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({ VpcEncryptionControls: [] });

    // Act
    const response = await call(`/${CONTROL_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should create a control with its name', async () => {
    // Arrange
    ec2Mock.on(CreateVpcEncryptionControlCommand).resolves({ VpcEncryptionControl: CONTROL });

    // Act
    const response = await call('/', 'POST', { vpcId: VPC_ID, name: 'app-encryption' });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      TagSpecifications: [
        {
          ResourceType: 'vpc-encryption-control',
          Tags: [{ Key: 'Name', Value: 'app-encryption' }],
        },
      ],
    });
  });

  it('should enforce with the chosen exclusions on and the others off', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcEncryptionControlsCommand)
      .resolves({ VpcEncryptionControls: [{ ...CONTROL, ResourceExclusions: {} }] });
    ec2Mock.on(ModifyVpcEncryptionControlCommand).resolves({ VpcEncryptionControl: CONTROL });

    // Act
    const response = await call(`/${CONTROL_ID}`, 'PUT', {
      mode: 'enforce',
      exclusions: ['internet-gateway', 'api-gateway'],
      previousExclusions: [],
    });

    // Assert
    expect(response).toEqual({ status: 204, body: null });
    expect(ec2Mock.commandCalls(ModifyVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcEncryptionControlId: CONTROL_ID,
      Mode: 'enforce',
      InternetGatewayExclusion: 'enable',
      EgressOnlyInternetGatewayExclusion: 'disable',
      NatGatewayExclusion: 'disable',
      VirtualPrivateGatewayExclusion: 'disable',
      VpcPeeringExclusion: 'disable',
      LambdaExclusion: 'disable',
      VpcLatticeExclusion: 'disable',
      ElasticFileSystemExclusion: 'disable',
      GlobalAcceleratorExclusion: 'disable',
      ApiGatewayV2Exclusion: 'enable',
    });
  });

  it('should answer 409 when an exclusion was turned on after the page opened', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({
      VpcEncryptionControls: [{ ...CONTROL, ResourceExclusions: { Lambda: { State: 'enabled' } } }],
    });

    // Act
    const response = await call(`/${CONTROL_ID}`, 'PUT', {
      mode: 'enforce',
      exclusions: ['internet-gateway'],
      previousExclusions: [],
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(ModifyVpcEncryptionControlCommand)).toHaveLength(0);
  });

  it('should keep the exclusions when the mode changes to monitor', async () => {
    // Arrange
    ec2Mock.on(ModifyVpcEncryptionControlCommand).resolves({ VpcEncryptionControl: CONTROL });

    // Act
    await call(`/${CONTROL_ID}`, 'PUT', { mode: 'monitor' });

    // Assert
    expect(ec2Mock.commandCalls(ModifyVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcEncryptionControlId: CONTROL_ID,
      Mode: 'monitor',
    });
  });

  it('should refuse an exclusion it does not know', async () => {
    // Act
    const response = await call(`/${CONTROL_ID}`, 'PUT', {
      mode: 'enforce',
      exclusions: ['instance'],
      previousExclusions: [],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should list what blocks Enforce mode in the VPC of the control', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({ VpcEncryptionControls: [CONTROL] });
    // The last page with resources carries a token too
    ec2Mock
      .on(GetVpcResourcesBlockingEncryptionEnforcementCommand)
      .resolvesOnce({
        NonCompliantResources: [
          { Id: 'i-0abc', Type: 'instance', Description: 'No encryption.', IsExcludable: false },
        ],
        NextToken: 'end',
      })
      .resolvesOnce({ NonCompliantResources: [] });

    // Act
    const response = await call(`/${CONTROL_ID}/blocking-resources`);

    // Assert
    expect(response.body).toEqual({
      blockingResources: [{ id: 'i-0abc', type: 'instance', description: 'No encryption.' }],
    });
    expect(
      ec2Mock
        .commandCalls(GetVpcResourcesBlockingEncryptionEnforcementCommand)
        .map((sent) => sent.args[0].input),
    ).toEqual([
      { VpcId: VPC_ID, NextToken: undefined },
      { VpcId: VPC_ID, NextToken: 'end' },
    ]);
  });

  it('should delete a control', async () => {
    // Arrange
    ec2Mock.on(DeleteVpcEncryptionControlCommand).resolves({ VpcEncryptionControl: CONTROL });

    // Act
    const response = await call(`/${CONTROL_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({ status: 204, body: null });
  });
});
