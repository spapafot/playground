import { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import { createCognitoClient } from './cognito-client.js';
import type { CognitoContext } from './cognito-context.js';
import { createCognitoRoutes } from './routes.js';
import { countUserPools } from './user-pool-routes.js';

// The IAM key differs from the IAM module's "iam" because the client factory refuses a second
// provider for a key. The dashboard counts user pools only.
export const cognitoModule: ServiceModule = {
  id: 'cognito',
  name: 'Cognito',
  resourceLabel: 'User pools',
  create: ({ clients, config }) => {
    const context: CognitoContext = {
      cognito: clients.provider('cognito', createCognitoClient),
      cognitoIdentity: clients.provider(
        'cognito-identity',
        (baseConfig) => new CognitoIdentityClient(baseConfig),
      ),
      iam: clients.provider('cognito-iam', (baseConfig) => new IAMClient(baseConfig)),
      lambda: clients.provider('cognito-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      wafv2: clients.provider('cognito-wafv2', (baseConfig) => new WAFV2Client(baseConfig)),
      emulatorHttp: clients.provider('cognito-http', (baseConfig) => baseConfig.requestHandler),
      emulatorEndpoint: config.emulatorEndpoint,
    };
    return {
      routes: createCognitoRoutes(context),
      countResources: () => countUserPools(context),
    };
  },
};
