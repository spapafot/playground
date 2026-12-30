import type { AmplifyClient } from '@aws-sdk/client-amplify';
import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { FirehoseClient } from '@aws-sdk/client-firehose';
import type { GetWafClient } from './waf-common.js';

/** Getters of the clients that the WAF console needs. */
export interface WafContext {
  waf: GetWafClient;
  /** For the names of the resources that a web ACL can protect. */
  elbv2: () => ElasticLoadBalancingV2Client;
  apiGateway: () => APIGatewayClient;
  cognito: () => CognitoIdentityProviderClient;
  amplify: () => AmplifyClient;
  /** A distribution names its web ACL itself, so WAF's own operations refuse it. */
  cloudFront: () => CloudFrontClient;
  /** For the counts of the requests. */
  cloudwatch: () => CloudWatchClient;
  /** For the streams that logs can go to. */
  firehose: () => FirehoseClient;
  region: string;
}
