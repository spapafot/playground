import { acmModule } from './acm/index.js';
import { amplifyModule } from './amplify/index.js';
import { apigatewayModule } from './apigateway/index.js';
import { bedrockModule } from './bedrock/index.js';
import { agentCoreModule } from './bedrock-agentcore/index.js';
import { cloudformationModule } from './cloudformation/index.js';
import { cloudFrontModule } from './cloudfront/index.js';
import { cloudwatchModule } from './cloudwatch/index.js';
import { cognitoModule } from './cognito/index.js';
import { dynamodbModule } from './dynamodb/index.js';
import { ec2Module } from './ec2/index.js';
import { ecrModule } from './ecr/index.js';
import { ecsModule } from './ecs/index.js';
import { eventbridgeModule } from './eventbridge/index.js';
import { firehoseModule } from './firehose/index.js';
import { iamModule } from './iam/index.js';
import { kinesisModule } from './kinesis/index.js';
import { kmsModule } from './kms/index.js';
import { lambdaModule } from './lambda/index.js';
import { lightsailModule } from './lightsail/index.js';
import { rdsModule } from './rds/index.js';
import { route53Module } from './route53/index.js';
import { s3Module } from './s3/index.js';
import { secretsManagerModule } from './secretsmanager/index.js';
import type { ServiceModule } from './service-module.js';
import { snsModule } from './sns/index.js';
import { sqsModule } from './sqs/index.js';
import { ssmModule } from './ssm/index.js';
import { stepFunctionsModule } from './stepfunctions/index.js';
import { vpcModule } from './vpc/index.js';
import { wafModule } from './waf/index.js';

export const serviceModules: ServiceModule[] = [
  s3Module,
  sqsModule,
  dynamodbModule,
  snsModule,
  eventbridgeModule,
  iamModule,
  cloudwatchModule,
  lambdaModule,
  apigatewayModule,
  ec2Module,
  cognitoModule,
  ecrModule,
  ecsModule,
  bedrockModule,
  agentCoreModule,
  rdsModule,
  secretsManagerModule,
  kmsModule,
  lightsailModule,
  vpcModule,
  amplifyModule,
  acmModule,
  ssmModule,
  stepFunctionsModule,
  cloudformationModule,
  route53Module,
  wafModule,
  kinesisModule,
  firehoseModule,
  cloudFrontModule,
];
