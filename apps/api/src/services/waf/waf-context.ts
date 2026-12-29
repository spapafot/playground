import type { AmplifyClient } from '@aws-sdk/client-amplify';
import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { GetWafClient } from './waf-common.js';

/** Getters of the clients that the WAF console needs. */
export interface WafContext {
  waf: GetWafClient;
  /** For the names of the resources that a web ACL can protect. */
  elbv2: () => ElasticLoadBalancingV2Client;
  apiGateway: () => APIGatewayClient;
  cognito: () => CognitoIdentityProviderClient;
  amplify: () => AmplifyClient;
  /** For the counts of the requests. */
  cloudwatch: () => CloudWatchClient;
  region: string;
}
