import { AmplifyClient } from '@aws-sdk/client-amplify';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { SNSClient } from '@aws-sdk/client-sns';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import type { AmplifyContext } from './amplify-context.js';
import { countApps } from './amplify-service.js';
import { createAmplifyRoutes } from './routes.js';

// Amplify Hosting. The other services' keys differ from their modules' because the client
// factory refuses a second provider for a key.
export const amplifyModule: ServiceModule = {
  id: 'amplify',
  name: 'Amplify',
  resourceLabel: 'Apps',
  create: ({ clients, config }) => {
    const context: AmplifyContext = {
      amplify: clients.provider('amplify', (baseConfig) => new AmplifyClient(baseConfig)),
      s3: clients.s3,
      cloudwatch: clients.provider(
        'amplify-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      sns: clients.provider('amplify-sns', (baseConfig) => new SNSClient(baseConfig)),
      wafv2: clients.provider('amplify-wafv2', (baseConfig) => new WAFV2Client(baseConfig)),
      emulatorHttp: clients.provider('amplify-http', (baseConfig) => baseConfig.requestHandler),
      emulatorEndpoint: config.emulatorEndpoint,
      apiPort: config.apiPort,
    };
    return {
      routes: createAmplifyRoutes(context),
      countResources: () => countApps(context),
    };
  },
};
