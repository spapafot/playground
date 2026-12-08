import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { LambdaClient } from '@aws-sdk/client-lambda';
import type { ServiceModule } from '../service-module.js';
import { createApigatewayService } from './apigateway-service.js';
import { createHttpApiService } from './http-api-service.js';
import { createRestApiService } from './rest-api-service.js';
import { createApigatewayRoutes } from './routes.js';

/** Where the emulator serves deployed APIs: <endpoint>/_aws/execute-api/<api id>/... */
const EXECUTE_API_PATH = '/_aws/execute-api';

export const apigatewayModule: ServiceModule = {
  id: 'apigateway',
  name: 'API Gateway',
  resourceLabel: 'APIs',
  create: ({ clients, config }) => {
    const getHttpClient = clients.provider(
      'apigateway',
      (baseConfig) => new ApiGatewayV2Client(baseConfig),
    );
    const getRestClient = clients.provider(
      'apigateway-rest',
      (baseConfig) => new APIGatewayClient(baseConfig),
    );
    // Its own Lambda client, so this module never depends on the Lambda module's code
    const getLambdaClient = clients.provider(
      'apigateway-lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    );
    const executeApiBaseUrl = new URL(EXECUTE_API_PATH, config.emulatorEndpoint).toString();
    const httpApis = createHttpApiService(
      getHttpClient,
      getLambdaClient,
      executeApiBaseUrl,
      config.region,
    );
    const restApis = createRestApiService(
      getRestClient,
      getLambdaClient,
      executeApiBaseUrl,
      config.region,
    );
    const apis = createApigatewayService(httpApis, restApis);
    return {
      routes: createApigatewayRoutes({ apis, httpApis, restApis }),
      countResources: apis.countApis,
    };
  },
};
