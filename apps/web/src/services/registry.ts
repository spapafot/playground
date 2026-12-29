import { acmService } from './acm/acm-service';
import { apigatewayService } from './apigateway/apigateway-service';
import { bedrockService } from './bedrock/bedrock-service';
import { amplifyService } from './amplify/amplify-service';
import { agentCoreService } from './bedrock-agentcore/agentcore-service';
import { cloudformationService } from './cloudformation/cloudformation-service';
import { cloudFrontService } from './cloudfront/cloudfront-service';
import { cloudwatchService } from './cloudwatch/cloudwatch-service';
import { cognitoService } from './cognito/cognito-service';
import { dynamodbService } from './dynamodb/dynamodb-service';
import { ec2Service } from './ec2/ec2-service';
import { ecrService } from './ecr/ecr-service';
import { ecsService } from './ecs/ecs-service';
import { eventbridgeService } from './eventbridge/eventbridge-service';
import { firehoseService } from './firehose/firehose-service';
import { iamService } from './iam/iam-service';
import { kinesisService } from './kinesis/kinesis-service';
import { kmsService } from './kms/kms-service';
import { lambdaService } from './lambda/lambda-service';
import { lightsailService } from './lightsail/lightsail-service';
import { rdsService } from './rds/rds-service';
import { route53Service } from './route53/route53-service';
import { s3Service } from './s3/s3-service';
import { secretsManagerService } from './secretsmanager/secretsmanager-service';
import { snsService } from './sns/sns-service';
import { sqsService } from './sqs/sqs-service';
import { ssmService } from './ssm/ssm-service';
import { stepFunctionsService } from './stepfunctions/stepfunctions-service';
import type { ServiceDefinition } from './types';
import { vpcService } from './vpc/vpc-service';
import { wafService } from './waf/waf-service';

/**
 * Every service the console offers. To add one, create its pages and definition under
 * src/services/<id>/ and append the definition here; the shell derives the routes, side
 * navigation, breadcrumbs, services menu, search and dashboard entries from this list.
 */
export const serviceRegistry: ServiceDefinition[] = [
  s3Service,
  sqsService,
  dynamodbService,
  snsService,
  eventbridgeService,
  iamService,
  cloudwatchService,
  lambdaService,
  apigatewayService,
  ec2Service,
  cognitoService,
  ecrService,
  ecsService,
  bedrockService,
  agentCoreService,
  rdsService,
  secretsManagerService,
  kmsService,
  lightsailService,
  vpcService,
  amplifyService,
  acmService,
  ssmService,
  stepFunctionsService,
  cloudformationService,
  route53Service,
  wafService,
  kinesisService,
  firehoseService,
  cloudFrontService,
];

export function findServiceById(id: string): ServiceDefinition | undefined {
  return serviceRegistry.find((service) => service.id === id);
}
