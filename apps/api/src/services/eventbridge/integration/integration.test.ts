import {
  CreateConnectionCommand,
  DescribeApiDestinationCommand,
  DescribeConnectionCommand,
  EventBridgeClient,
  ListConnectionsCommand,
  UpdateApiDestinationCommand,
  UpdateConnectionCommand,
} from '@aws-sdk/client-eventbridge';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { createEventBridgeRoutes } from '../routes.js';
import { getApiDestination, updateApiDestination } from './api-destination-service.js';
import {
  createConnection,
  getConnection,
  listConnections,
  updateConnection,
} from './connection-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const context = createTestContext();
const CONNECTION_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:connection/orders-key/0f1e2d3c`;
const DESTINATION_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:api-destination/orders/4b5a6978`;
const NO_PARAMETERS = { headers: [], queryStrings: [], bodies: [] };

describe('connections', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should follow every page of connections', async () => {
    // Arrange
    eventBridgeMock
      .on(ListConnectionsCommand)
      .resolvesOnce({
        Connections: [{ Name: 'a', ConnectionState: 'AUTHORIZED', AuthorizationType: 'BASIC' }],
        NextToken: 'next',
      })
      .resolves({ Connections: [{ Name: 'b', ConnectionState: 'DEAUTHORIZED' }] });

    // Act
    const connections = await listConnections(context);

    // Assert
    expect(connections).toMatchObject([
      { name: 'a', state: 'AUTHORIZED', authorizationType: 'BASIC' },
      { name: 'b', state: 'DEAUTHORIZED', authorizationType: null },
    ]);
  });

  it('should read the authorization and the parameters without their secrets', async () => {
    eventBridgeMock.on(DescribeConnectionCommand).resolves({
      Name: 'orders-key',
      ConnectionArn: CONNECTION_ARN,
      ConnectionState: 'AUTHORIZED',
      AuthorizationType: 'API_KEY',
      AuthParameters: {
        ApiKeyAuthParameters: { ApiKeyName: 'x-api-key' },
        InvocationHttpParameters: {
          HeaderParameters: [{ Key: 'x-team', Value: 'orders', IsValueSecret: false }],
          QueryStringParameters: [{ Key: 'token', IsValueSecret: true }],
        },
      },
    });

    const connection = await getConnection(context, 'orders-key');

    expect(connection).toMatchObject({
      apiKeyName: 'x-api-key',
      username: null,
      oauth: null,
      invocationParameters: {
        headers: [{ key: 'x-team', value: 'orders', isSecret: false }],
        queryStrings: [{ key: 'token', value: null, isSecret: true }],
        bodies: [],
      },
    });
  });

  it('should send only the parameters of the chosen authorization type', async () => {
    eventBridgeMock.on(CreateConnectionCommand).resolves({ ConnectionArn: CONNECTION_ARN });

    await createConnection(context, {
      name: 'orders-oauth',
      authorization: {
        type: 'OAUTH_CLIENT_CREDENTIALS',
        oauth: {
          authorizationEndpoint: 'https://auth.example.com/token',
          httpMethod: 'POST',
          clientId: 'client',
          clientSecret: 'secret',
          parameters: { ...NO_PARAMETERS, bodies: [{ key: 'scope', value: 'x', isSecret: false }] },
        },
        invocationParameters: NO_PARAMETERS,
      },
    });

    const input = eventBridgeMock.commandCalls(CreateConnectionCommand)[0]?.args[0].input;
    expect(input?.AuthorizationType).toBe('OAUTH_CLIENT_CREDENTIALS');
    expect(input?.AuthParameters).toEqual({
      InvocationHttpParameters: {
        HeaderParameters: [],
        QueryStringParameters: [],
        BodyParameters: [],
      },
      OAuthParameters: {
        AuthorizationEndpoint: 'https://auth.example.com/token',
        HttpMethod: 'POST',
        ClientParameters: { ClientID: 'client', ClientSecret: 'secret' },
        OAuthHttpParameters: {
          HeaderParameters: [],
          QueryStringParameters: [],
          BodyParameters: [{ Key: 'scope', Value: 'x', IsValueSecret: false }],
        },
      },
    });
  });

  it('should say plainly that a connection is being deleted or gone', async () => {
    // Arrange: EventBridge begins its message with "Failed to describe the connection(s)."
    const missing = Object.assign(new Error('Failed to describe the connection(s).'), {
      name: 'ResourceNotFoundException',
    });
    eventBridgeMock
      .on(DescribeConnectionCommand)
      .resolvesOnce({ Name: 'orders-key', ConnectionState: 'DELETING' })
      .rejects(missing);
    const save = () => updateConnection(context, 'orders-key', { description: 'Orders' });

    // Act and assert
    await expect(save()).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      message: 'The connection orders-key is being deleted.',
    });
    await expect(save()).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      message: 'The connection orders-key does not exist.',
    });
    expect(eventBridgeMock.commandCalls(UpdateConnectionCommand)).toHaveLength(0);
  });

  it('should keep the authorization and clear the description and key of an update', async () => {
    eventBridgeMock.on(DescribeConnectionCommand).resolves({ Name: 'orders-key' });
    eventBridgeMock.on(UpdateConnectionCommand).resolves({ ConnectionArn: CONNECTION_ARN });

    await updateConnection(context, 'orders-key', {});

    const input = eventBridgeMock.commandCalls(UpdateConnectionCommand)[0]?.args[0].input;
    expect(input).toEqual({ Name: 'orders-key', Description: '', KmsKeyIdentifier: '' });
  });

  describe('when the connection changed since the form was opened', () => {
    const OAUTH = {
      authorizationEndpoint: 'https://auth.example.com/token',
      httpMethod: 'POST' as const,
      clientId: 'client',
      parameters: NO_PARAMETERS,
    };
    const opened = {
      authorizationType: 'OAUTH_CLIENT_CREDENTIALS' as const,
      apiKeyName: null,
      username: null,
      oauth: OAUTH,
      invocationParameters: NO_PARAMETERS,
    };
    const authorization = {
      type: 'OAUTH_CLIENT_CREDENTIALS' as const,
      oauth: { ...OAUTH, clientId: 'other', clientSecret: 'secret' },
      invocationParameters: NO_PARAMETERS,
    };
    const stored = {
      Name: 'orders-key',
      AuthorizationType: 'OAUTH_CLIENT_CREDENTIALS' as const,
      AuthParameters: {
        OAuthParameters: {
          AuthorizationEndpoint: OAUTH.authorizationEndpoint,
          HttpMethod: 'POST' as const,
          ClientParameters: { ClientID: 'client' },
        },
        ConnectivityParameters: {
          ResourceParameters: {
            ResourceConfigurationArn: 'arn:private',
            ResourceAssociationArn: '',
          },
        },
      },
    };

    it('should send only the changed settings', async () => {
      eventBridgeMock.on(DescribeConnectionCommand).resolves(stored);
      eventBridgeMock.on(UpdateConnectionCommand).resolves({ ConnectionArn: CONNECTION_ARN });

      await updateConnection(
        context,
        'orders-key',
        { description: 'Orders', kmsKeyIdentifier: 'alias/before' },
        { kmsKeyIdentifier: 'alias/before', authorization: opened },
      );

      const input = eventBridgeMock.commandCalls(UpdateConnectionCommand)[0]?.args[0].input;
      expect(input).toEqual({ Name: 'orders-key', Description: 'Orders' });
    });

    it('should keep the private endpoint of an edited authorization', async () => {
      eventBridgeMock.on(DescribeConnectionCommand).resolves(stored);
      eventBridgeMock.on(UpdateConnectionCommand).resolves({ ConnectionArn: CONNECTION_ARN });

      await updateConnection(context, 'orders-key', { authorization }, { authorization: opened });

      const input = eventBridgeMock.commandCalls(UpdateConnectionCommand)[0]?.args[0].input;
      expect(input?.AuthParameters).toMatchObject({
        OAuthParameters: { ClientParameters: { ClientID: 'other', ClientSecret: 'secret' } },
        ConnectivityParameters: {
          ResourceParameters: { ResourceConfigurationArn: 'arn:private' },
        },
      });
    });

    it('should refuse to replace an authorization that somebody else changed', async () => {
      eventBridgeMock.on(DescribeConnectionCommand).resolves({
        ...stored,
        AuthParameters: {
          ...stored.AuthParameters,
          InvocationHttpParameters: {
            HeaderParameters: [{ Key: 'x-team', Value: 'orders', IsValueSecret: false }],
          },
        },
      });

      const save = updateConnection(
        context,
        'orders-key',
        { authorization },
        { authorization: opened },
      );

      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(eventBridgeMock.commandCalls(UpdateConnectionCommand)).toHaveLength(0);
    });
  });
});

describe('API destinations', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should name the connection of a destination and leave out an unset rate limit', async () => {
    eventBridgeMock.on(DescribeApiDestinationCommand).resolves({
      Name: 'orders',
      ApiDestinationArn: DESTINATION_ARN,
      ConnectionArn: CONNECTION_ARN,
      InvocationEndpoint: 'https://example.com/orders/*',
      HttpMethod: 'POST',
      ApiDestinationState: 'ACTIVE',
    });

    const destination = await getApiDestination(context, 'orders');

    expect(destination).toMatchObject({
      connectionName: 'orders-key',
      rateLimitPerSecond: null,
      description: null,
    });
  });

  /** The destination that the settings below were read from. */
  const STORED = {
    Name: 'orders',
    ConnectionArn: CONNECTION_ARN,
    InvocationEndpoint: 'https://example.com/orders',
    HttpMethod: 'PUT' as const,
  };

  it('should refuse another connection when the endpoint was changed elsewhere', async () => {
    // Arrange: the credentials are for the endpoint that the form shows
    const elsewhere = { ...STORED, InvocationEndpoint: 'https://elsewhere.example.com' };
    eventBridgeMock.on(DescribeApiDestinationCommand).resolves(elsewhere);
    const loaded = {
      connectionArn: CONNECTION_ARN,
      endpoint: STORED.InvocationEndpoint,
      httpMethod: STORED.HttpMethod,
    };

    // Act
    const save = updateApiDestination(
      context,
      'orders',
      { ...loaded, connectionArn: `${CONNECTION_ARN}-other` },
      loaded,
    );

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(eventBridgeMock.commandCalls(UpdateApiDestinationCommand)).toHaveLength(0);
  });

  it('should say plainly that an API destination is gone', async () => {
    const missing = Object.assign(new Error('Failed to describe the api-destination(s).'), {
      name: 'ResourceNotFoundException',
    });
    eventBridgeMock.on(DescribeApiDestinationCommand).rejects(missing);

    await expect(getApiDestination(context, 'orders')).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      message: 'The API destination orders does not exist.',
    });
  });

  it('should send an empty description to clear it', async () => {
    eventBridgeMock.on(DescribeApiDestinationCommand).resolves(STORED);
    eventBridgeMock.on(UpdateApiDestinationCommand).resolves({});

    await updateApiDestination(context, 'orders', {
      connectionArn: CONNECTION_ARN,
      endpoint: 'https://example.com/orders',
      httpMethod: 'PUT',
    });

    expect(
      eventBridgeMock.commandCalls(UpdateApiDestinationCommand)[0]?.args[0].input,
    ).toMatchObject({ Name: 'orders', Description: '', HttpMethod: 'PUT' });
  });

  it('should send only the settings that changed since the form was opened', async () => {
    eventBridgeMock.on(DescribeApiDestinationCommand).resolves(STORED);
    eventBridgeMock.on(UpdateApiDestinationCommand).resolves({});
    const loaded = {
      description: 'Orders',
      connectionArn: CONNECTION_ARN,
      endpoint: 'https://example.com/orders',
      httpMethod: 'PUT' as const,
      rateLimitPerSecond: 10,
    };

    await updateApiDestination(
      context,
      'orders',
      { ...loaded, description: undefined, rateLimitPerSecond: 20 },
      loaded,
    );

    expect(eventBridgeMock.commandCalls(UpdateApiDestinationCommand)[0]?.args[0].input).toEqual({
      Name: 'orders',
      Description: '',
      InvocationRateLimitPerSecond: 20,
    });
  });
});

describe('integration routes', () => {
  const routes = createEventBridgeRoutes(context);

  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should refuse an API key connection without its value', async () => {
    const response = await routes.request('/connections', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'orders-key',
        authorization: {
          type: 'API_KEY',
          apiKeyName: 'x-api-key',
          invocationParameters: NO_PARAMETERS,
        },
      }),
    });

    expect(response.status).toBe(400);
    expect(eventBridgeMock.commandCalls(CreateConnectionCommand)).toHaveLength(0);
  });

  it('should refuse an endpoint that is not https', async () => {
    const response = await routes.request('/api-destinations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'orders',
        connectionArn: CONNECTION_ARN,
        endpoint: 'http://example.com/orders',
        httpMethod: 'POST',
      }),
    });

    expect(response.status).toBe(400);
  });
});
