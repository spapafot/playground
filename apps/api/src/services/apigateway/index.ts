import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { LambdaClient } from '@aws-sdk/client-lambda';
import type { ServiceModule } from '../service-module.js';
import type { ApigatewayContext } from './apigateway-context.js';
import { createApigatewayService } from './apis/apis-service.js';
import { createHttpApiService } from './http-apis/http-api-service.js';
import { createRestApiService } from './rest-apis/rest-api-service.js';
import { createApigatewayRoutes } from './routes.js';

/** Where the emulator serves deployed APIs: <endpoint>/_aws/execute-api/<api id>/... */
const EXECUTE_API_PATH = '/_aws/execute-api';

export const apigatewayModule: ServiceModule = {
  id: 'apigateway',
  name: 'API Gateway',
  resourceLabel: 'APIs',
  create: ({ clients, config }) => {
    const context: ApigatewayContext = {
      http: clients.provider('apigateway', (baseConfig) => new ApiGatewayV2Client(baseConfig)),
      rest: clients.provider('apigateway-rest', (baseConfig) => new APIGatewayClient(baseConfig)),
      lambda: clients.provider('apigateway-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      executeApiBaseUrl: new URL(EXECUTE_API_PATH, config.emulatorEndpoint).toString(),
      region: config.region,
    };
    const httpApis = createHttpApiService(context);
    const restApis = createRestApiService(context);
    const apis = createApigatewayService(httpApis, restApis);
    return {
      routes: createApigatewayRoutes({ apis, httpApis, restApis }),
      countResources: apis.countApis,
    };
  },
};
