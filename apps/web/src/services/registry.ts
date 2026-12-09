import { apigatewayService } from './apigateway/apigateway-service';
import { bedrockService } from './bedrock/bedrock-service';
import { amplifyService } from './amplify/amplify-service';
import { agentCoreService } from './bedrock-agentcore/agentcore-service';
import { cloudwatchService } from './cloudwatch/cloudwatch-service';
import { cognitoService } from './cognito/cognito-service';
import { dynamodbService } from './dynamodb/dynamodb-service';
import { ec2Service } from './ec2/ec2-service';
import { ecrService } from './ecr/ecr-service';
import { ecsService } from './ecs/ecs-service';
import { eventbridgeService } from './eventbridge/eventbridge-service';
import { iamService } from './iam/iam-service';
import { kmsService } from './kms/kms-service';
import { lambdaService } from './lambda/lambda-service';
import { lightsailService } from './lightsail/lightsail-service';
import { rdsService } from './rds/rds-service';
import { s3Service } from './s3/s3-service';
import { secretsManagerService } from './secretsmanager/secretsmanager-service';
import { snsService } from './sns/sns-service';
import { sqsService } from './sqs/sqs-service';
import type { ServiceDefinition } from './types';
import { vpcService } from './vpc/vpc-service';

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
];

export function findServiceById(id: string): ServiceDefinition | undefined {
  return serviceRegistry.find((service) => service.id === id);
}

export function searchServices(searchText: string): ServiceDefinition[] {
  const normalizedText = searchText.trim().toLowerCase();
  if (!normalizedText) {
    return serviceRegistry;
  }
  return serviceRegistry.filter((service) =>
    [service.name, service.fullName, service.description].some((field) =>
      field.toLowerCase().includes(normalizedText),
    ),
  );
}
