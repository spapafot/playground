import {
  CognitoIdentityProviderClient,
  CreateUserPoolReplicaCommand,
  DeleteUserPoolReplicaCommand,
  ListUserPoolReplicasCommand,
  UpdateUserPoolReplicaCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { createReplicaRoutes } from './routes.js';

const POOL_ID = 'us-east-1_abc123';
const REPLICAS_PATH = `/user-pools/${POOL_ID}/replicas`;

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });
const routes = createReplicaRoutes({ cognito: () => client } as unknown as CognitoContext);

function poolArn(regionName: string): string {
  return `arn:aws:cognito-idp:${regionName}:000000000000:userpool/${POOL_ID}`;
}

function send(method: string, path: string, body: unknown) {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => cognitoMock.reset());

describe('Cognito replica routes', () => {
  it('should list the replicas of every page with the primary first', async () => {
    // Arrange
    cognitoMock
      .on(ListUserPoolReplicasCommand, { UserPoolId: POOL_ID })
      .resolvesOnce({
        UserPoolReplicas: [
          {
            RegionName: 'eu-west-1',
            Status: 'INACTIVE',
            Role: 'SECONDARY',
            UserPoolArn: poolArn('eu-west-1'),
          },
        ],
        NextToken: 'next',
      })
      .resolvesOnce({
        UserPoolReplicas: [
          {
            RegionName: 'us-east-1',
            Status: 'ACTIVE',
            Role: 'PRIMARY',
            UserPoolArn: poolArn('us-east-1'),
          },
        ],
      });

    // Act
    const response = await routes.request(REPLICAS_PATH);

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      replicas: [
        {
          regionName: 'us-east-1',
          status: 'ACTIVE',
          role: 'PRIMARY',
          userPoolArn: poolArn('us-east-1'),
        },
        {
          regionName: 'eu-west-1',
          status: 'INACTIVE',
          role: 'SECONDARY',
          userPoolArn: poolArn('eu-west-1'),
        },
      ],
    });
    expect(cognitoMock.commandCalls(ListUserPoolReplicasCommand)[1]?.args[0].input.NextToken).toBe(
      'next',
    );
  });

  it('should create a replica and answer 201 with it', async () => {
    cognitoMock.on(CreateUserPoolReplicaCommand).resolves({
      UserPoolReplica: { RegionName: 'eu-west-1', Status: 'CREATING', Role: 'SECONDARY' },
    });

    const response = await send('POST', REPLICAS_PATH, { regionName: 'eu-west-1' });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      replica: {
        regionName: 'eu-west-1',
        status: 'CREATING',
        role: 'SECONDARY',
        userPoolArn: null,
      },
    });
    expect(cognitoMock.commandCalls(CreateUserPoolReplicaCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      RegionName: 'eu-west-1',
    });
  });

  it('should activate a replica', async () => {
    cognitoMock.on(UpdateUserPoolReplicaCommand).resolves({});

    const response = await send('PATCH', `${REPLICAS_PATH}/eu-west-1`, { status: 'ACTIVE' });

    expect(response.status).toBe(204);
    expect(cognitoMock.commandCalls(UpdateUserPoolReplicaCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      RegionName: 'eu-west-1',
      Status: 'ACTIVE',
    });
  });

  it('should delete a replica', async () => {
    cognitoMock.on(DeleteUserPoolReplicaCommand).resolves({});

    const response = await routes.request(`${REPLICAS_PATH}/eu-west-1`, { method: 'DELETE' });

    expect(response.status).toBe(204);
    expect(cognitoMock.commandCalls(DeleteUserPoolReplicaCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      RegionName: 'eu-west-1',
    });
  });

  it.each([
    ['a Region that is no Region name', 'POST', REPLICAS_PATH, { regionName: 'Mars' }],
    ['a status Cognito sets itself', 'PATCH', `${REPLICAS_PATH}/eu-west-1`, { status: 'CREATING' }],
  ])('should refuse %s', async (_case, method, path, body) => {
    const response = await send(method, path, body);

    expect(response.status).toBe(400);
    expect(cognitoMock.calls()).toHaveLength(0);
  });
});
