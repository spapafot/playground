import type { ProtectableType, Scope } from './waf-types';

export const SCOPE_LABELS: Readonly<Record<Scope, string>> = {
  REGIONAL: 'Regional',
  CLOUDFRONT: 'CloudFront (Global)',
};

/** Everything regional is in the only Region of the emulator. */
export const REGION_LABELS: Readonly<Record<Scope, string>> = {
  REGIONAL: 'US East (N. Virginia)',
  CLOUDFRONT: 'Global (CloudFront)',
};

export const RESOURCE_TYPE_LABELS: Readonly<Record<ProtectableType, string>> = {
  APPLICATION_LOAD_BALANCER: 'Application Load Balancer',
  API_GATEWAY: 'Amazon API Gateway REST API',
  COGNITO_USER_POOL: 'Amazon Cognito user pool',
  CLOUDFRONT: 'Amazon CloudFront distribution',
  AMPLIFY: 'AWS Amplify app',
};

/** What a web ACL of the scope can protect. */
export const TYPES_OF_SCOPE: Readonly<Record<Scope, string>> = {
  REGIONAL: 'Application Load Balancers, REST API stages and Amazon Cognito user pools',
  CLOUDFRONT: 'CloudFront distributions and Amplify apps',
};

export const ADD_RESOURCES_LABELS: Readonly<Record<Scope, string>> = {
  REGIONAL: 'Add regional resources',
  CLOUDFRONT: 'Add CloudFront or Amplify resources',
};

export const WEB_ACL_LIST_TITLE = 'Protection packs (web ACLs)';
export const WEB_ACL_LABEL = 'protection pack (web ACL)';
/** The most capacity that AWS gives a web ACL or a rule group. */
export const MAX_CAPACITY = 5000;
