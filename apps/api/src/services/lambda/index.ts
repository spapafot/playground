import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { IoTClient } from '@aws-sdk/client-iot';
import { SchemasClient } from '@aws-sdk/client-schemas';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { LambdaCoreClient } from '@aws-sdk/client-lambda-core';
import { LambdaMicrovmsClient } from '@aws-sdk/client-lambda-microvms';
import { RDSClient } from '@aws-sdk/client-rds';
import { S3Client } from '@aws-sdk/client-s3';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import { EmulatorConnection } from '../../emulator/connection.js';
import type { ServiceModule } from '../service-module.js';
import { createArchiveDownloader } from './code/archive-download.js';
import { countFunctions } from './functions/functions-service.js';
import type { LambdaContext } from './lambda-context.js';
import { withMissingResourceTexts } from './missing-resource.js';
import { createLambdaRoutes } from './routes.js';
import { createWebClient } from './web-functions/web-client.js';

const EXECUTE_API_PATH = '/_aws/execute-api';

export const lambdaModule: ServiceModule = {
  id: 'lambda',
  name: 'Lambda',
  resourceLabel: 'Functions',
  create: ({ clients, config }) => {
    // Own clients under own keys: Lambda reads and connects other services' resources without
    // depending on their modules
    const context: LambdaContext = {
      lambda: clients.provider('lambda', (baseConfig) =>
        withMissingResourceTexts(new LambdaClient(baseConfig)),
      ),
      lambdaCore: clients.provider('lambda-core', (baseConfig) => new LambdaCoreClient(baseConfig)),
      lambdaWeb: clients.provider('lambda-web', (baseConfig) => createWebClient(baseConfig)),
      lambdaMicrovms: clients.provider(
        'lambda-microvms',
        (baseConfig) => new LambdaMicrovmsClient(baseConfig),
      ),
      iam: clients.provider('lambda-iam', (baseConfig) => new IAMClient(baseConfig)),
      logs: clients.provider('lambda-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
      cloudWatch: clients.provider(
        'lambda-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      cognito: clients.provider(
        'lambda-cognito',
        (baseConfig) => new CognitoIdentityProviderClient(baseConfig),
      ),
      dynamoDb: clients.provider('lambda-dynamodb', (baseConfig) => new DynamoDBClient(baseConfig)),
      httpApis: clients.provider(
        'lambda-http-apis',
        (baseConfig) => new ApiGatewayV2Client(baseConfig),
      ),
      restApis: clients.provider(
        'lambda-rest-apis',
        (baseConfig) => new APIGatewayClient(baseConfig),
      ),
      loadBalancing: clients.provider(
        'lambda-load-balancing',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
      scheduler: clients.provider(
        'lambda-scheduler',
        (baseConfig) => new SchedulerClient(baseConfig),
      ),
      ec2: clients.provider('lambda-ec2', (baseConfig) => new EC2Client(baseConfig)),
      rds: clients.provider('lambda-rds', (baseConfig) => new RDSClient(baseConfig)),
      eventBridge: clients.provider(
        'lambda-eventbridge',
        (baseConfig) => new EventBridgeClient(baseConfig),
      ),
      iot: clients.provider('lambda-iot', (baseConfig) => new IoTClient(baseConfig)),
      schemas: clients.provider('lambda-schemas', (baseConfig) => new SchemasClient(baseConfig)),
      s3: clients.provider(
        'lambda-s3',
        (baseConfig) =>
          new S3Client({
            ...baseConfig,
            // The emulator only accepts path-style addressing
            forcePathStyle: true,
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED',
          }),
      ),
      sns: clients.provider('lambda-sns', (baseConfig) => new SNSClient(baseConfig)),
      sqs: clients.provider(
        'lambda-sqs',
        // The emulator returns queue URLs on the real amazonaws.com host
        (baseConfig) => new SQSClient({ ...baseConfig, useQueueUrlAsEndpoint: false }),
      ),
      downloadArchive: createArchiveDownloader(config, new EmulatorConnection(config)),
      executeApiBaseUrl: new URL(EXECUTE_API_PATH, config.emulatorEndpoint).toString(),
      region: config.region,
    };
    return { routes: createLambdaRoutes(context), countResources: () => countFunctions(context) };
  },
};
