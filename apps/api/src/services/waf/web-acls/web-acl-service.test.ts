import {
  APIGatewayClient,
  GetRestApisCommand,
  GetStagesCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  ListUserPoolsCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  AssociateWebACLCommand,
  CreateWebACLCommand,
  DeleteWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLCommand,
  GetWebACLForResourceCommand,
  ListLoggingConfigurationsCommand,
  ListResourcesForWebACLCommand,
  ListTagsForResourceCommand,
  ListWebACLsCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const elbMock = mockClient(ElasticLoadBalancingV2Client);
const apiGatewayMock = mockClient(APIGatewayClient);
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const send = createTestRoutes();

const WAF_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl';
const SHOP = { Id: '1', Name: 'shop', ARN: `${WAF_ARN}/shop/1` };
const OTHER = { Id: '9', Name: 'other', ARN: `${WAF_ARN}/other/9` };
const LOAD_BALANCER = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/1';
const STAGE = 'arn:aws:apigateway:us-east-1::/restapis/abc/stages/dev';
const POOL = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_a';

beforeEach(() => {
  for (const mock of [wafMock, elbMock, apiGatewayMock, cognitoMock]) mock.reset();
  wafMock.on(GetWebACLCommand).resolves({ WebACL: SHOP as never, LockToken: 'token' });
  wafMock.on(ListTagsForResourceCommand).resolves({});
  wafMock.on(GetWebACLForResourceCommand).resolves({});
  wafMock.on(AssociateWebACLCommand).resolves({});
  wafMock.on(DisassociateWebACLCommand).resolves({});
  wafMock.on(DeleteWebACLCommand).resolves({});
  elbMock.on(DescribeLoadBalancersCommand).resolves({
    LoadBalancers: [
      { LoadBalancerArn: LOAD_BALANCER, LoadBalancerName: 'web', Type: 'application' },
      { LoadBalancerArn: 'nlb', LoadBalancerName: 'tcp', Type: 'network' },
    ],
  });
  apiGatewayMock.on(GetRestApisCommand).resolves({ items: [{ id: 'abc', name: 'orders' }] });
  apiGatewayMock.on(GetStagesCommand).resolves({ item: [{ stageName: 'dev' }] });
  cognitoMock
    .on(ListUserPoolsCommand)
    .resolves({ UserPools: [{ Id: 'us-east-1_a', Name: 'users' }] });
  cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Arn: POOL } });
});

describe('GET /web-acls/options', () => {
  it('should offer the web ACLs of one scope by name', async () => {
    // Arrange
    wafMock.on(ListWebACLsCommand, { Scope: 'CLOUDFRONT' }).resolves({
      // The emulator sends a marker with the last page too
      NextMarker: 'shop',
      WebACLs: [
        { ...SHOP, Description: 'Stops bots' },
        { ...OTHER, Description: '' },
      ],
    });

    // Act
    const { body } = await send('GET', '/web-acls/options?scope=CLOUDFRONT');

    // Assert
    expect(body.webAcls).toEqual([
      { arn: OTHER.ARN, name: 'other', description: null },
      { arn: SHOP.ARN, name: 'shop', description: 'Stops bots' },
    ]);
    expect(wafMock.commandCalls(ListWebACLsCommand)).toHaveLength(1);
  });

  it('should refuse a scope that WAF does not have', async () => {
    const { status } = await send('GET', '/web-acls/options?scope=GLOBAL');

    expect(status).toBe(400);
    expect(wafMock.calls()).toHaveLength(0);
  });
});

describe('GET /web-acls', () => {
  beforeEach(() => {
    wafMock.on(ListWebACLsCommand).resolves({});
    wafMock.on(ListLoggingConfigurationsCommand).resolves({});
  });

  it('should list both scopes with the number of rules and the state of logging', async () => {
    // Arrange
    wafMock
      .on(ListWebACLsCommand, { Scope: 'REGIONAL' })
      .resolves({ WebACLs: [SHOP], NextMarker: 'shop' })
      .on(ListWebACLsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({ WebACLs: [{ ...OTHER, Description: 'The site' }], NextMarker: 'other' })
      .on(ListLoggingConfigurationsCommand, { Scope: 'REGIONAL' })
      .resolves({ LoggingConfigurations: [{ ResourceArn: SHOP.ARN, LogDestinationConfigs: [] }] })
      .on(GetWebACLCommand, { Name: 'shop' })
      .resolves({ WebACL: { ...SHOP, Rules: [{}, {}] } as never });

    // Act
    const { body } = await send('GET', '/web-acls');

    // Assert
    const shop = { id: '1', name: 'shop', arn: SHOP.ARN, scope: 'REGIONAL', description: null };
    const other = { id: '9', name: 'other', arn: OTHER.ARN, scope: 'CLOUDFRONT' };
    expect(body.webAcls).toEqual([
      { ...shop, ruleCount: 2, isLoggingEnabled: true },
      { ...other, description: 'The site', ruleCount: 0, isLoggingEnabled: false },
    ]);
    expect(wafMock.commandCalls(ListWebACLsCommand)).toHaveLength(2);
  });

  it('should read on with the marker after a full page', async () => {
    // Arrange
    const fullPage = Array.from({ length: 100 }, (_, index) => ({ Id: `${index}` }));
    wafMock
      .on(ListWebACLsCommand, { Scope: 'REGIONAL', NextMarker: undefined })
      .resolves({ WebACLs: fullPage, NextMarker: 'last of page 1' })
      .on(ListWebACLsCommand, { Scope: 'REGIONAL', NextMarker: 'last of page 1' })
      .resolves({ WebACLs: [{ Id: '100' }], NextMarker: 'last of page 2' });

    // Act
    const { body } = await send('GET', '/web-acls');

    // Assert
    expect(body.webAcls.map((webAcl: { id: string }) => webAcl.id)).toEqual(
      Array.from({ length: 101 }, (_, index) => `${index}`),
    );
  });
});

describe('POST /web-acls', () => {
  const input = {
    name: 'shop',
    scope: 'REGIONAL',
    description: null,
    defaultAction: { Allow: {} },
    cloudWatchMetrics: true,
    sampledRequests: true,
    metricName: 'shop',
    rules: [],
    resources: [
      { arn: LOAD_BALANCER, webAclArn: null },
      { arn: STAGE, webAclArn: OTHER.ARN },
    ],
  };

  beforeEach(() => {
    wafMock.on(CreateWebACLCommand).resolves({ Summary: { ...SHOP, LockToken: 'new-token' } });
    wafMock
      .on(GetWebACLForResourceCommand, { ResourceArn: STAGE })
      .resolves({ WebACL: OTHER as never });
  });

  it('should create the web ACL and put it on the resources', async () => {
    const { status, body } = await send('POST', '/web-acls', input);

    expect(status).toBe(201);
    expect(body.webAcl).toMatchObject({ id: '1', name: 'shop', scope: 'REGIONAL' });
    expect(wafMock.commandCalls(AssociateWebACLCommand).map((call) => call.args[0].input)).toEqual([
      { ResourceArn: LOAD_BALANCER, WebACLArn: SHOP.ARN },
      { ResourceArn: STAGE, WebACLArn: SHOP.ARN },
    ]);
  });

  it('should undo everything when one resource can not be protected', async () => {
    wafMock
      .on(AssociateWebACLCommand, { ResourceArn: STAGE, WebACLArn: SHOP.ARN })
      .rejects(wafError('WAFUnavailableEntityException', 'Not ready'));

    const { status, body } = await send('POST', '/web-acls', input);

    expect(status).toBe(404);
    expect(body.error.message).toBe('Not ready');
    expect(wafMock.commandCalls(DisassociateWebACLCommand)[0]?.args[0].input).toEqual({
      ResourceArn: LOAD_BALANCER,
    });
    expect(wafMock.commandCalls(DeleteWebACLCommand)[0]?.args[0].input).toMatchObject({
      Id: '1',
      LockToken: 'new-token',
    });
  });

  it('should say what stays when it can not be undone', async () => {
    wafMock
      .on(AssociateWebACLCommand, { ResourceArn: STAGE, WebACLArn: SHOP.ARN })
      .rejects(wafError('WAFUnavailableEntityException', 'Not ready'))
      .on(DeleteWebACLCommand)
      .rejects(wafError('WAFInternalErrorException', 'Busy'));

    const { body } = await send('POST', '/web-acls', input);

    expect(body.error.message).toBe('Not ready. The new web ACL shop could not be deleted again.');
  });

  it('should take a metric name with all the characters of WAF', async () => {
    const { status } = await send('POST', '/web-acls', { ...input, metricName: 'shop.eu:web#1/a' });

    expect(status).toBe(201);
  });

  it('should change no resource when one got another web ACL meanwhile', async () => {
    const resources = input.resources.map(({ arn }) => ({ arn, webAclArn: null }));

    const { status, body } = await send('POST', '/web-acls', { ...input, resources });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(body.error.message).toMatch(/ has the web ACL \S+ now, which changed since .+ saved\.$/);
    expect(wafMock.commandCalls(AssociateWebACLCommand)).toHaveLength(0);
    expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(1);
  });
});

describe('resources', () => {
  const PATH = '/web-acls/regional/shop/1/resources';

  it('should list what a Regional web ACL can protect, with the web ACL it has', async () => {
    wafMock
      .on(GetWebACLForResourceCommand, { ResourceArn: STAGE })
      .resolves({ WebACL: OTHER as never });

    const { body } = await send('GET', '/resources?scope=REGIONAL');

    expect(body.resources).toEqual([
      { arn: LOAD_BALANCER, name: 'web', type: 'APPLICATION_LOAD_BALANCER', webAcl: null },
      {
        arn: STAGE,
        name: 'orders - dev',
        type: 'API_GATEWAY',
        webAcl: { arn: OTHER.ARN, name: 'other' },
      },
      { arn: POOL, name: 'users', type: 'COGNITO_USER_POOL', webAcl: null },
    ]);
  });

  it('should list the protected resources, also one that no longer exists', async () => {
    wafMock
      .on(ListResourcesForWebACLCommand)
      .resolves({})
      .on(ListResourcesForWebACLCommand, { ResourceType: 'APPLICATION_LOAD_BALANCER' })
      .resolves({ ResourceArns: ['arn:gone', LOAD_BALANCER] });

    const { body } = await send('GET', PATH);

    expect(body.resources).toEqual([
      { arn: 'arn:gone', type: 'APPLICATION_LOAD_BALANCER', name: null },
      { arn: LOAD_BALANCER, type: 'APPLICATION_LOAD_BALANCER', name: 'web' },
    ]);
  });

  it('should give a resource its old web ACL back when a later one fails', async () => {
    wafMock
      .on(GetWebACLForResourceCommand, { ResourceArn: STAGE })
      .resolves({ WebACL: OTHER as never })
      .on(AssociateWebACLCommand, { ResourceArn: POOL })
      .rejects(wafError('WAFUnavailableEntityException'));

    const { status } = await send('POST', PATH, {
      resources: [
        { arn: STAGE, webAclArn: OTHER.ARN },
        { arn: POOL, webAclArn: null },
      ],
    });

    expect(status).toBe(404);
    expect(wafMock.commandCalls(AssociateWebACLCommand).at(-1)?.args[0].input).toEqual({
      ResourceArn: STAGE,
      WebACLArn: OTHER.ARN,
    });
  });

  it('should not take off another web ACL than the one of the page', async () => {
    wafMock
      .on(GetWebACLForResourceCommand, { ResourceArn: STAGE })
      .resolves({ WebACL: OTHER as never });

    const { status } = await send('DELETE', `${PATH}?arn=${encodeURIComponent(STAGE)}`);

    expect(status).toBe(409);
    expect(wafMock.commandCalls(DisassociateWebACLCommand)).toHaveLength(0);
  });
});

describe('DELETE /web-acls', () => {
  it('should try again with a new lock token when somebody saved in between', async () => {
    wafMock
      .on(DeleteWebACLCommand)
      .rejectsOnce(wafError('WAFOptimisticLockException'))
      .resolves({});

    const { status } = await send('DELETE', '/web-acls/regional/shop/1');

    expect(status).toBe(204);
    expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(2);
  });

  it('should say why a web ACL in use stays', async () => {
    const message = 'your resource is being used by another resource';
    wafMock.on(DeleteWebACLCommand).rejects(wafError('WAFAssociatedItemException', message));

    const { status, body } = await send('DELETE', '/web-acls/regional/shop/1');

    expect(status).toBe(409);
    expect(body.error.message).toBe(message);
  });
});
