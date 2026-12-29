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
  AMPLIFY: 'AWS Amplify app',
};

export const ADD_RESOURCES_LABELS: Readonly<Record<Scope, string>> = {
  REGIONAL: 'Add regional resources',
  CLOUDFRONT: 'Add Amplify resources',
};

export const WEB_ACL_LIST_TITLE = 'Protection packs (web ACLs)';
export const WEB_ACL_LABEL = 'protection pack (web ACL)';
/** The most capacity that AWS gives a web ACL or a rule group. */
export const MAX_CAPACITY = 5000;
