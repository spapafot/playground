import {
  type AttachmentStatus,
  AttachInternetGatewayCommand,
  CreateInternetGatewayCommand,
  DeleteInternetGatewayCommand,
  DescribeInternetGatewaysCommand,
  DetachInternetGatewayCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createInternetGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const GATEWAY_ID = 'igw-0abc';
const VPC_ID = 'vpc-0abc';
// EC2 answers "available" for an internet gateway attachment, a state the SDK type leaves out
const AVAILABLE = 'available' as AttachmentStatus;

function routes() {
  return createInternetGatewaysRoutes(createTestContext());
}

function notFoundError() {
  return Object.assign(new Error(`The internetGateway ID '${GATEWAY_ID}' does not exist`), {
    name: 'InvalidInternetGatewayID.NotFound',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/internet-gateways', () => {
  it('should show an available attachment as attached and a gateway without one as detached', async () => {
    // Arrange
    ec2Mock.on(DescribeInternetGatewaysCommand).resolves({
      InternetGateways: [
        {
          InternetGatewayId: GATEWAY_ID,
          OwnerId: '000000000000',
          Attachments: [{ State: AVAILABLE, VpcId: VPC_ID }],
          Tags: [{ Key: 'Name', Value: 'web' }],
        },
        { InternetGatewayId: 'igw-0def', Attachments: [], Tags: [] },
      ],
    });

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        internetGateways: [
          {
            internetGatewayId: GATEWAY_ID,
            name: 'web',
            state: 'attached',
            vpcId: VPC_ID,
            ownerId: '000000000000',
            tags: [{ key: 'Name', value: 'web' }],
          },
          {
            internetGatewayId: 'igw-0def',
            name: null,
            state: 'detached',
            vpcId: null,
            ownerId: null,
            tags: [],
          },
        ],
      },
    });
  });
});

describe('GET /api/vpc/internet-gateways/:internetGatewayId', () => {
  it('should answer 404 when the emulator does not know the gateway', async () => {
    // Arrange
    ec2Mock.on(DescribeInternetGatewaysCommand).rejects(notFoundError());

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should answer 400 when the ID is not an internet gateway ID', async () => {
    // Act
    const response = await callRoutes(routes(), '/vpc-0abc');

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('POST /api/vpc/internet-gateways', () => {
  it('should create the gateway with the Name tag first and answer 201', async () => {
    // Arrange
    ec2Mock.on(CreateInternetGatewayCommand).resolves({
      InternetGateway: {
        InternetGatewayId: GATEWAY_ID,
        Attachments: [],
        Tags: [
          { Key: 'Name', Value: 'web' },
          { Key: 'team', Value: 'blue' },
        ],
      },
    });

    // Act
    const response = await callRoutes(routes(), '/', 'POST', {
      name: ' web ',
      tags: [
        { key: 'Name', value: 'ignored' },
        { key: 'team', value: 'blue' },
      ],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      internetGateway: { internetGatewayId: GATEWAY_ID, name: 'web', state: 'detached' },
    });
    expect(ec2Mock.commandCalls(CreateInternetGatewayCommand)[0]?.args[0].input).toEqual({
      TagSpecifications: [
        {
          ResourceType: 'internet-gateway',
          Tags: [
            { Key: 'Name', Value: 'web' },
            { Key: 'team', Value: 'blue' },
          ],
        },
      ],
    });
  });

  it('should send no tag specifications without a name or tags', async () => {
    // Arrange
    ec2Mock
      .on(CreateInternetGatewayCommand)
      .resolves({ InternetGateway: { InternetGatewayId: GATEWAY_ID } });

    // Act
    await callRoutes(routes(), '/', 'POST', { tags: [] });

    // Assert
    expect(ec2Mock.commandCalls(CreateInternetGatewayCommand)[0]?.args[0].input).toEqual({
      TagSpecifications: undefined,
    });
  });
});

describe('POST /api/vpc/internet-gateways/:internetGatewayId/attachment', () => {
  it('should attach the gateway to the VPC and answer 204', async () => {
    // Arrange
    ec2Mock.on(AttachInternetGatewayCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}/attachment`, 'POST', {
      vpcId: VPC_ID,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(AttachInternetGatewayCommand)[0]?.args[0].input).toEqual({
      InternetGatewayId: GATEWAY_ID,
      VpcId: VPC_ID,
    });
  });

  it('should answer 409 when the gateway is already attached', async () => {
    // Arrange
    ec2Mock.on(AttachInternetGatewayCommand).rejects(
      Object.assign(new Error('resource igw-0abc is already associated'), {
        name: 'Resource.AlreadyAssociated',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}/attachment`, 'POST', {
      vpcId: VPC_ID,
    });

    // Assert
    expect(response.status).toBe(409);
  });

  it('should answer 400 without a VPC ID', async () => {
    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}/attachment`, 'POST', {});

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('DELETE /api/vpc/internet-gateways/:internetGatewayId/attachment', () => {
  it('should detach the gateway from the VPC it is attached to', async () => {
    // Arrange
    ec2Mock.on(DescribeInternetGatewaysCommand).resolves({
      InternetGateways: [
        { InternetGatewayId: GATEWAY_ID, Attachments: [{ State: AVAILABLE, VpcId: VPC_ID }] },
      ],
    });
    ec2Mock.on(DetachInternetGatewayCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}/attachment`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DetachInternetGatewayCommand)[0]?.args[0].input).toEqual({
      InternetGatewayId: GATEWAY_ID,
      VpcId: VPC_ID,
    });
  });

  it('should answer 409 when the gateway is not attached', async () => {
    // Arrange
    ec2Mock.on(DescribeInternetGatewaysCommand).resolves({
      InternetGateways: [{ InternetGatewayId: GATEWAY_ID, Attachments: [] }],
    });

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}/attachment`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'Gateway.NotAttached' } },
    });
    expect(ec2Mock.commandCalls(DetachInternetGatewayCommand)).toHaveLength(0);
  });
});

describe('DELETE /api/vpc/internet-gateways/:internetGatewayId', () => {
  it('should delete the gateway and answer 204', async () => {
    // Arrange
    ec2Mock
      .on(DescribeInternetGatewaysCommand)
      .resolves({ InternetGateways: [{ InternetGatewayId: GATEWAY_ID }] });
    ec2Mock.on(DeleteInternetGatewayCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteInternetGatewayCommand)).toHaveLength(1);
  });

  it('should answer 404 for a missing gateway instead of the emulator Malformed error', async () => {
    // Arrange
    ec2Mock.on(DescribeInternetGatewaysCommand).rejects(notFoundError());

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(DeleteInternetGatewayCommand)).toHaveLength(0);
  });

  it('should answer 409 while the gateway is attached', async () => {
    // Arrange
    ec2Mock
      .on(DescribeInternetGatewaysCommand)
      .resolves({ InternetGateways: [{ InternetGatewayId: GATEWAY_ID }] });
    ec2Mock.on(DeleteInternetGatewayCommand).rejects(
      Object.assign(new Error('has dependencies'), {
        name: 'DependencyViolation',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes(), `/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
  });
});
