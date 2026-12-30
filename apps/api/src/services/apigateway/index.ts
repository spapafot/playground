import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { ACMClient } from '@aws-sdk/client-acm';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import type { ApigatewayContext } from './apigateway-context.js';
import { createAccountService } from './account/account-service.js';
import { createApigatewayService } from './apis/apis-service.js';
import { createApiSettingsService } from './api-settings/api-settings-service.js';
import { withMissingResourceTexts } from './missing-resource.js';
import { createHttpApiService } from './http-apis/http-api-service.js';
import { createHttpAuthorizersService } from './http-authorizers/http-authorizers-service.js';
import { createHttpLoggingService } from './http-logging/http-logging-service.js';
import { createHttpMetricsService } from './http-metrics/http-metrics-service.js';
import { createRestApiService } from './rest-apis/rest-api-service.js';
import { createRestAuthorizersService } from './rest-authorizers/rest-authorizers-service.js';
import { createRestCorsService } from './rest-cors/rest-cors-service.js';
import { createRestMethodsService } from './rest-methods/rest-methods-service.js';
import { createRestModelsService } from './rest-models/rest-models-service.js';
import { createRestStagesService } from './rest-stages/rest-stages-service.js';
import { createVpcLinksService } from './vpc-links/vpc-links-service.js';
import { createApiKeysService } from './api-keys/api-keys-service.js';
import { createClientCertificatesService } from './client-certificates/client-certificates-service.js';
import { createApiImportService } from './api-import/api-import-service.js';
import { createWebSocketApiService } from './websocket-apis/websocket-api-service.js';
import { createWebSocketAuthorizersService } from './websocket-apis/websocket-authorizers-service.js';
import { createWebSocketModelsService } from './websocket-apis/websocket-models-service.js';
import { createWebSocketStageSettingsService } from './websocket-apis/websocket-stage-settings-service.js';
import { createAgentCoreTargetsService } from './agentcore-targets/agentcore-targets-service.js';
import { createAccessAssociationsService } from './domain-names/access-associations-service.js';
import { createApiMappingsService } from './domain-names/api-mappings-service.js';
import { createDomainNamesService } from './domain-names/domain-names-service.js';
import { createUsagePlansService } from './usage-plans/usage-plans-service.js';
import { createApigatewayRoutes } from './routes.js';

/** Where the emulator serves deployed APIs: <endpoint>/_aws/execute-api/<api id>/... */
const EXECUTE_API_PATH = '/_aws/execute-api';

export const apigatewayModule: ServiceModule = {
  id: 'apigateway',
  name: 'API Gateway',
  resourceLabel: 'APIs',
  create: ({ clients, config }) => {
    const context: ApigatewayContext = {
      http: clients.provider('apigateway', (baseConfig) =>
        withMissingResourceTexts(new ApiGatewayV2Client(baseConfig)),
      ),
      rest: clients.provider('apigateway-rest', (baseConfig) =>
        withMissingResourceTexts(new APIGatewayClient(baseConfig)),
      ),
      lambda: clients.provider('apigateway-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      ec2: clients.provider('apigateway-ec2', (baseConfig) => new EC2Client(baseConfig)),
      elb: clients.provider(
        'apigateway-elbv2',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
      iam: clients.provider('apigateway-iam', (baseConfig) => new IAMClient(baseConfig)),
      acm: clients.provider('apigateway-acm', (baseConfig) => new ACMClient(baseConfig)),
      agentCore: clients.provider(
        'apigateway-agentcore-control',
        (baseConfig) => new BedrockAgentCoreControlClient(baseConfig),
      ),
      s3: clients.s3,
      cloudwatch: clients.provider(
        'apigateway-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      wafv2: clients.provider('apigateway-wafv2', (baseConfig) => new WAFV2Client(baseConfig)),
      executeApiBaseUrl: new URL(EXECUTE_API_PATH, config.emulatorEndpoint).toString(),
      region: config.region,
    };
    const httpApis = createHttpApiService(context);
    const restApis = createRestApiService(context);
    const apis = createApigatewayService(httpApis, restApis);
    const apiMappings = createApiMappingsService(context);
    const accessAssociations = createAccessAssociationsService(context);
    return {
      routes: createApigatewayRoutes({
        account: createAccountService(context),
        apis,
        httpApis,
        apiSettings: createApiSettingsService(context),
        httpAuthorizers: createHttpAuthorizersService(context),
        httpLogging: createHttpLoggingService(context, httpApis),
        httpMetrics: createHttpMetricsService(context),
        restApis,
        restMethods: createRestMethodsService(context),
        restAuthorizers: createRestAuthorizersService(context),
        restModels: createRestModelsService(context),
        restCors: createRestCorsService(context),
        restStages: createRestStagesService(context),
        vpcLinks: createVpcLinksService(context),
        apiKeys: createApiKeysService(context),
        usagePlans: createUsagePlansService(context),
        clientCertificates: createClientCertificatesService(context),
        domainNames: createDomainNamesService(context, apiMappings, accessAssociations),
        apiMappings,
        accessAssociations,
        apiImport: createApiImportService(context),
        webSocketApis: createWebSocketApiService(context),
        webSocketAuthorizers: createWebSocketAuthorizersService(context),
        webSocketModels: createWebSocketModelsService(context),
        webSocketStageSettings: createWebSocketStageSettingsService(context),
        agentCoreTargets: createAgentCoreTargetsService(context),
      }),
      countResources: apis.countApis,
    };
  },
};
