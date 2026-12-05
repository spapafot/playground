import { IAMClient } from '@aws-sdk/client-iam';
import type { ServiceModule } from '../service-module.js';
import { createCognitoClient } from './cognito-client.js';
import type { CognitoContext } from './cognito-context.js';
import { createCognitoRoutes } from './routes.js';
import { countUserPools } from './user-pool-routes.js';

// Cognito user pools only; identity pools are out of scope. The IAM key differs from the IAM
// module's "iam" because the client factory refuses a second provider for a key.
export const cognitoModule: ServiceModule = {
  id: 'cognito',
  name: 'Cognito',
  resourceLabel: 'User pools',
  create: ({ clients, config }) => {
    const context: CognitoContext = {
      cognito: clients.provider('cognito', createCognitoClient),
      iam: clients.provider('cognito-iam', (baseConfig) => new IAMClient(baseConfig)),
      emulatorHttp: clients.provider('cognito-http', (baseConfig) => baseConfig.requestHandler),
      emulatorEndpoint: config.emulatorEndpoint,
    };
    return {
      routes: createCognitoRoutes(context),
      countResources: () => countUserPools(context),
    };
  },
};
