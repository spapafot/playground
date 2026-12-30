import { describe, expect, it } from 'vitest';

import { resourceHref, resourceNameFromArn } from './resource-pages';

const PREFIX = 'arn:aws:events:us-east-1:000000000000';
const LOAD_BALANCER_PREFIX = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer';
const WAF_PREFIX = 'arn:aws:wafv2:us-east-1:000000000000';
const STATES_PREFIX = 'arn:aws:states:us-east-1:000000000000';

describe('resourceNameFromArn', () => {
  it('should read the name of an API destination and a connection before their ID', () => {
    expect(resourceNameFromArn(`${PREFIX}:api-destination/orders/4b5a6978`)).toBe('orders');
    expect(resourceNameFromArn(`${PREFIX}:connection/orders-key/0f1e2d3c`)).toBe('orders-key');
  });

  it('should read the name of a load balancer of every type', () => {
    expect(resourceNameFromArn(`${LOAD_BALANCER_PREFIX}/app/web/4b5a6978`)).toBe('web');
    expect(resourceNameFromArn(`${LOAD_BALANCER_PREFIX}/net/tcp/0f1e2d3c`)).toBe('tcp');
    expect(resourceNameFromArn(`${LOAD_BALANCER_PREFIX}/old`)).toBe('old');
  });

  it('should read the last segment of other resources', () => {
    expect(resourceNameFromArn(`${PREFIX}:event-bus/orders`)).toBe('orders');
    expect(resourceNameFromArn('arn:aws:sqs:us-east-1:000000000000:orders')).toBe('orders');
  });

  it('should give a parameter with levels its leading slash back', () => {
    const parameters = 'arn:aws:ssm:us-east-1:000000000000:parameter';
    expect(resourceNameFromArn(`${parameters}/app/prod/url`)).toBe('/app/prod/url');
    expect(resourceNameFromArn(`${parameters}/api.key`)).toBe('api.key');
  });
});

describe('resourceHref', () => {
  it.each([
    ['arn:aws:sqs:us-east-1:000000000000:orders', '/sqs/queues/orders'],
    ['arn:aws:s3:::invoices/2026/may.pdf', '/s3/buckets/invoices'],
    ['arn:aws:lambda:us-east-1:000000000000:function:resize:live', '/lambda/functions/resize'],
    [
      'arn:aws:dynamodb:us-east-1:000000000000:table/orders/stream/2026-01-01T00:00:00.000',
      '/dynamodb/tables/orders',
    ],
    ['arn:aws:iam::000000000000:role/service-role/builder', '/iam/roles/builder'],
    ['arn:aws:iam::000000000000:user/ana', '/iam/users/ana'],
    ['arn:aws:iam::000000000000:group/admins', '/iam/groups/admins'],
    [
      'arn:aws:ecr:us-east-1:000000000000:repository/team/web',
      '/ecr/private-registry/repositories/team%2Fweb',
    ],
    [`${PREFIX}:event-bus/orders`, '/eventbridge/event-buses/orders'],
    [
      'arn:aws:secretsmanager:us-east-1:000000000000:secret:db-a1b2c3:password:AWSCURRENT:',
      '/secretsmanager/secret/arn%3Aaws%3Asecretsmanager%3Aus-east-1%3A000000000000%3Asecret%3Adb-a1b2c3',
    ],
    ['arn:aws:acm:us-east-1:000000000000:certificate/4b5a-6978', '/acm/certificates/4b5a-6978'],
    [`${LOAD_BALANCER_PREFIX}/app/web/4b5a6978`, '/ec2/load-balancers/web'],
    [`${LOAD_BALANCER_PREFIX}/old`, '/ec2/load-balancers/old?type=classic'],
    [
      'arn:aws:apigateway:us-east-1:000000000000:/domainnames/api.example.net',
      '/apigateway/domain-names/rest/api.example.net',
    ],
    [
      'arn:aws:apigateway:us-east-1::/domainnames/api.example.net',
      '/apigateway/domain-names/http/api.example.net',
    ],
    [
      'arn:aws:cloudfront::000000000000:distribution/E4B5A6978',
      '/cloudfront/distributions/E4B5A6978',
    ],
    [
      'arn:aws:cloudfront::000000000000:origin-access-control/E4B5A6978',
      '/cloudfront/origin-access/E4B5A6978',
    ],
    ['arn:aws:cloudfront::000000000000:function/create', '/cloudfront/functions/details/create'],
    ['arn:aws:route53:::hostedzone/Z4B5A6978', '/route53/hosted-zones/Z4B5A6978'],
    ['arn:aws:route53:::healthcheck/4b5a-6978', '/route53/health-checks/4b5a-6978'],
    ['arn:aws:route53:::cidrcollection/4b5a-6978', '/route53/cidr-collections/4b5a-6978'],
    [
      'arn:aws:ssm:us-east-1:000000000000:parameter/app/prod/url',
      '/ssm/parameters/%2Fapp%2Fprod%2Furl/overview',
    ],
    ['arn:aws:ssm:us-east-1:000000000000:parameter/api.key', '/ssm/parameters/api.key/overview'],
    [`${WAF_PREFIX}:regional/webacl/shop/1a-2b`, '/waf/web-acls?webAcl=regional%2Fshop%2F1a-2b'],
    [`${WAF_PREFIX}:global/rulegroup/own/1a`, '/waf/rule-groups?ruleGroup=global%2Fown%2F1a'],
    [`${WAF_PREFIX}:regional/ipset/office/1a`, '/waf/ip-sets/regional/office/1a'],
    [`${WAF_PREFIX}:regional/regexpatternset/bots/1a`, '/waf/regex-pattern-sets/regional/bots/1a'],
    [`${STATES_PREFIX}:stateMachine:orders`, '/stepfunctions/state-machines/orders'],
    [`${STATES_PREFIX}:stateMachine:orders:live`, '/stepfunctions/state-machines/orders'],
    [
      `${STATES_PREFIX}:execution:orders:order-17`,
      '/stepfunctions/state-machines/orders/executions/order-17',
    ],
    [
      'arn:aws:cloudformation:us-east-1:000000000000:stack/shop/0f1e2d3c',
      '/cloudformation/stacks/arn%3Aaws%3Acloudformation%3Aus-east-1%3A000000000000%3Astack%2Fshop%2F0f1e2d3c',
    ],
    [
      'arn:aws:kinesis:us-east-1:000000000000:stream/clicks',
      '/kinesis/data-streams/details/clicks',
    ],
    [
      'arn:aws:kinesis:us-east-1:000000000000:stream/clicks/consumer/reports:1764577800',
      '/kinesis/data-streams/details/clicks',
    ],
    [
      'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders',
      '/firehose/streams/details/orders',
    ],
  ])('should lead %s to its page', (arn, href) => {
    expect(resourceHref(arn)).toBe(href);
  });

  it.each([
    'arn:aws:glue:us-east-1:000000000000:table/shop/clicks',
    `${PREFIX}:rule/nightly`,
    'arn:aws:kms:us-east-1:000000000000:alias/orders',
    'arn:aws:iam::000000000000:server-certificate/web',
    'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web/4b5a6978',
    'arn:aws:apigateway:us-east-1::/restapis/4b5a6978',
    'arn:aws:cloudfront::000000000000:cache-policy/4b5a-6978',
    'arn:aws:route53:::change/C4B5A6978',
    'arn:aws:ssm:us-east-1:000000000000:document/orders',
    `${STATES_PREFIX}:activity:approve`,
    `${STATES_PREFIX}:express:orders:order-17:4b5a6978`,
    `${STATES_PREFIX}:mapRun:orders/Each:4b5a6978`,
    'arn:aws:cloudformation:us-east-1:000000000000:changeSet/shop-1/0f1e2d3c',
    // A resource with the same name can exist here
    'arn:aws:ssm:eu-west-1:000000000000:parameter/shop/url',
    'arn:aws:sqs:us-east-1:123456789012:orders',
    'not an arn',
  ])('should have no page for %s', (arn) => {
    expect(resourceHref(arn)).toBeNull();
  });
});
