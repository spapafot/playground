import type {
  ProtectedResource,
  ResourceCandidate,
  RuleGroupDetail,
  RuleJson,
  WafKey,
  WebAclDetail,
  WebAclRow,
} from './waf-types';

export const webAclKey: WafKey = {
  scope: 'REGIONAL',
  name: 'shop',
  id: '11111111-2222-3333-4444-555555555555',
};
export const WEB_ACL_ARN = `arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop/${webAclKey.id}`;
export const WEB_ACL_ROUTE = `/api/waf/web-acls/regional/shop/${webAclKey.id}`;

export const webAclRow: WebAclRow = {
  ...webAclKey,
  arn: WEB_ACL_ARN,
  description: 'For the shop',
  ruleCount: 2,
  isLoggingEnabled: false,
};

export const globalWebAclRow: WebAclRow = {
  scope: 'CLOUDFRONT',
  name: 'site',
  id: '99999999-2222-3333-4444-555555555555',
  arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/site/99999999-2222-3333-4444-555555555555',
  description: null,
  ruleCount: 1,
  isLoggingEnabled: true,
};

export const headerRule: RuleJson = {
  Name: 'block-coffee',
  Priority: 0,
  Statement: {
    ByteMatchStatement: {
      SearchString: 'coffee',
      FieldToMatch: { SingleHeader: { Name: 'x-order-type' } },
      TextTransformations: [{ Priority: 0, Type: 'NONE' }],
      PositionalConstraint: 'EXACTLY',
    },
  },
  Action: { Block: {} },
  VisibilityConfig: {
    SampledRequestsEnabled: true,
    CloudWatchMetricsEnabled: true,
    MetricName: 'block-coffee',
  },
};

export const rateRule: RuleJson = {
  Name: 'per-client',
  Priority: 10,
  Statement: {
    RateBasedStatement: { Limit: 100, EvaluationWindowSec: 300, AggregateKeyType: 'IP' },
  },
  Action: { Count: {} },
  VisibilityConfig: {
    SampledRequestsEnabled: true,
    CloudWatchMetricsEnabled: true,
    MetricName: 'per-client',
  },
};

export const webAclDetail: WebAclDetail = {
  ...webAclKey,
  arn: WEB_ACL_ARN,
  description: 'For the shop',
  tags: { team: 'web' },
  document: {
    Name: 'shop',
    Id: webAclKey.id,
    ARN: WEB_ACL_ARN,
    Description: 'For the shop',
    DefaultAction: { Allow: {} },
    Capacity: 4,
    Rules: [headerRule, rateRule],
    CustomResponseBodies: { busy: { ContentType: 'TEXT_PLAIN', Content: 'Try again later' } },
    VisibilityConfig: {
      SampledRequestsEnabled: true,
      CloudWatchMetricsEnabled: true,
      MetricName: 'shop',
    },
  },
};

export const webAclRoutes = {
  '/api/waf/web-acls': { body: { webAcls: [webAclRow, globalWebAclRow] } },
  [WEB_ACL_ROUTE]: { body: { webAcl: webAclDetail } },
  [`${WEB_ACL_ROUTE}/resources`]: { body: { resources: [] } },
};

export const protectedLoadBalancer: ProtectedResource = {
  arn: 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/shop-lb/1234567890abcdef',
  name: 'shop-lb',
  type: 'APPLICATION_LOAD_BALANCER',
};

export const restApiCandidate: ResourceCandidate = {
  arn: 'arn:aws:apigateway:us-east-1::/restapis/abc123/stages/dev',
  name: 'orders - dev',
  type: 'API_GATEWAY',
  webAcl: null,
};

export const protectedCandidate: ResourceCandidate = {
  arn: 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/other-lb/1234567890abcdef',
  name: 'other-lb',
  type: 'APPLICATION_LOAD_BALANCER',
  webAcl: { arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/old/1', name: 'old' },
};

export const distributionCandidate: ResourceCandidate = {
  arn: 'arn:aws:cloudfront::000000000000:distribution/E0000000000001',
  name: 'site (E0000000000001)',
  type: 'CLOUDFRONT',
  webAcl: { arn: 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/old/1', name: 'old' },
};

export const ruleGroupKey: WafKey = {
  scope: 'REGIONAL',
  name: 'shared-rules',
  id: '22222222-3333-4444-5555-666666666666',
};
export const RULE_GROUP_ROUTE = `/api/waf/rule-groups/regional/shared-rules/${ruleGroupKey.id}`;

export const ruleGroupDetail: RuleGroupDetail = {
  ...ruleGroupKey,
  arn: `arn:aws:wafv2:us-east-1:000000000000:regional/rulegroup/shared-rules/${ruleGroupKey.id}`,
  description: 'Rules for all shops',
  document: {
    Name: 'shared-rules',
    Capacity: 100,
    Rules: [headerRule],
    VisibilityConfig: {
      SampledRequestsEnabled: true,
      CloudWatchMetricsEnabled: true,
      MetricName: 'shared-rules',
    },
  },
};

export const ruleGroupRoutes = {
  'GET /api/waf/rule-groups': {
    body: { ruleGroups: [{ ...ruleGroupDetail, ruleCount: 1, capacity: 100 }] },
  },
  [`GET ${RULE_GROUP_ROUTE}`]: { body: { ruleGroup: ruleGroupDetail } },
  [`GET ${RULE_GROUP_ROUTE}/rule-capacities`]: { body: { capacities: {} } },
};
