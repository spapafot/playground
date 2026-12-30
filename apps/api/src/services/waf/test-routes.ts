import { AmplifyClient } from '@aws-sdk/client-amplify';
import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { FirehoseClient } from '@aws-sdk/client-firehose';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import { toApiError } from '../../emulator/errors.js';
import { createWafRoutes } from './routes.js';

/** An error as the SDK throws it. The emulator answers 400 for all of WAF's. */
export function wafError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

/** The WAF routes on SDK clients that the tests mock, with the error answers of the app. */
export function createTestRoutes() {
  const { routes } = createWafRoutes({
    waf: () => new WAFV2Client({}),
    elbv2: () => new ElasticLoadBalancingV2Client({}),
    apiGateway: () => new APIGatewayClient({}),
    cognito: () => new CognitoIdentityProviderClient({}),
    amplify: () => new AmplifyClient({}),
    cloudFront: () => new CloudFrontClient({}),
    cloudwatch: () => new CloudWatchClient({}),
    firehose: () => new FirehoseClient({}),
    region: 'us-east-1',
  });
  routes.onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

  return async function send(method: string, path: string, body?: unknown) {
    const response = await routes.request(path, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined };
  };
}
