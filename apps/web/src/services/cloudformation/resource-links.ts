import { amplifyPaths } from '../amplify/amplify-paths';
import { apigatewayPaths } from '../apigateway/apigateway-paths';
import { safeguardsPaths } from '../bedrock/safeguards/safeguards-paths';
import { cloudFrontPaths } from '../cloudfront/cloudfront-paths';
import { cloudwatchPaths } from '../cloudwatch/cloudwatch-paths';
import { cognitoPaths } from '../cognito/cognito-paths';
import { identityPoolsPaths } from '../cognito/identity-pools/identity-pools-paths';
import { dynamodbPaths } from '../dynamodb/dynamodb-paths';
import { ec2Paths } from '../ec2/ec2-paths';
import { ecrPaths } from '../ecr/ecr-paths';
import { ecsPaths } from '../ecs/ecs-paths';
import { eventbridgePaths } from '../eventbridge/eventbridge-paths';
import { firehosePaths } from '../firehose/firehose-paths';
import { iamPaths } from '../iam/iam-paths';
import { kinesisPaths } from '../kinesis/kinesis-paths';
import { kmsPaths } from '../kms/kms-paths';
import { lambdaPaths } from '../lambda/lambda-paths';
import { rdsPaths } from '../rds/rds-paths';
import { resourceHref } from '../resource-pages';
import { route53Paths } from '../route53/route53-paths';
import { s3Paths } from '../s3/s3-paths';
import { snsPaths } from '../sns/sns-paths';
import { sqsPaths } from '../sqs/sqs-paths';
import { ssmPaths } from '../ssm/ssm-paths';
import { stepFunctionsPaths } from '../stepfunctions/stepfunctions-paths';
import {
  egressOnlyGatewayPaths,
  endpointPaths,
  natGatewayPaths,
  networkAclPaths,
  vpcPaths,
} from '../vpc/vpc-paths';
import { wafKeyFromArn, wafPaths } from '../waf/waf-paths';
import type { WafKey } from '../waf/waf-types';
import { cloudformationPaths } from './cloudformation-paths';
import type { StackResource } from './cloudformation-types';

type FindPage = (physicalId: string) => string | null;

function lastSegment(text: string, separator: string): string {
  return text.slice(text.lastIndexOf(separator) + 1);
}

/** The text after a part of an ARN, for the services that name a resource by it. */
function afterArnPart(part: string, toHref: (name: string) => string): FindPage {
  return (arn) => {
    const start = arn.indexOf(part);
    return arn.startsWith('arn:') && start >= 0 ? toHref(arn.slice(start + part.length)) : null;
  };
}

/** "function:resize:3" or "function:resize:live": a version or an alias of a function. */
function functionPart(toHref: (functionName: string, qualifier: string) => string): FindPage {
  return afterArnPart(':function:', (resource) => {
    const [functionName = '', qualifier = ''] = resource.split(':');
    return toHref(functionName, qualifier);
  });
}

/** "stateMachine:orders:3" or "stateMachine:orders:live": a version or an alias. */
function stateMachinePart(toHref: (name: string, qualifier: string) => string): FindPage {
  return afterArnPart(':stateMachine:', (resource) => {
    const [name = '', qualifier = ''] = resource.split(':');
    return toHref(name, qualifier);
  });
}

/** "loadbalancer/app/<name>/<id>" and "targetgroup/<name>/<id>". */
function nameInPath(part: string, toHref: (name: string) => string): FindPage {
  return afterArnPart(part, (path) => toHref(path.split('/')[0] ?? ''));
}

function loadBalancerHref(arn: string): string | null {
  const name = /:loadbalancer\/(?:app|net|gwy)\/([^/]+)\//.exec(arn)?.[1];
  return name ? ec2Paths.loadBalancer(name) : null;
}

/** "<name>|<id>|<scope>" */
function wafResource(toHref: (key: WafKey) => string): FindPage {
  return (physicalId) => {
    const [name, id, scope] = physicalId.split('|');
    const isScope = scope === 'REGIONAL' || scope === 'CLOUDFRONT';
    return name && id && isScope ? toHref({ name, id, scope }) : null;
  };
}

function wafLoggingHref(webAclArn: string): string | null {
  const key = wafKeyFromArn(webAclArn);
  return key && wafPaths.logging(key);
}

/**
 * The page of a resource by its CloudFormation type. The physical ID is what CloudFormation calls
 * the resource: a name for most types, a URL for a queue, an ARN or an ID for others.
 *
 * Types without a page in Playground are missing here, and so are those whose physical ID does
 * not say enough: a rule doesn't name its event bus, an app client not its user pool, a record not
 * its hosted zone, and an Elastic IP address is not its allocation ID.
 */
const PAGES = new Map<string, FindPage>(
  Object.entries({
    'AWS::Amplify::App': afterArnPart(':apps/', amplifyPaths.app),
    'AWS::ApiGateway::ApiKey': apigatewayPaths.apiKey,
    'AWS::ApiGateway::RestApi': apigatewayPaths.restResources,
    'AWS::ApiGateway::UsagePlan': apigatewayPaths.usagePlan,
    'AWS::AutoScaling::AutoScalingGroup': ec2Paths.autoScalingGroup,
    'AWS::Bedrock::Guardrail': afterArnPart(':guardrail/', safeguardsPaths.guardrail),
    'AWS::CertificateManager::Certificate': (arn) => resourceHref(arn),
    'AWS::CloudFormation::Stack': (stackId) => cloudformationPaths.stack(stackId),
    'AWS::CloudFront::Distribution': (id) => cloudFrontPaths.distribution(id),
    'AWS::CloudFront::OriginAccessControl': cloudFrontPaths.accessControl,
    'AWS::CloudWatch::Alarm': cloudwatchPaths.alarm,
    'AWS::CloudWatch::Dashboard': cloudwatchPaths.dashboard,
    'AWS::Cognito::IdentityPool': (id) => identityPoolsPaths.pool(id),
    'AWS::Cognito::UserPool': (id) => cognitoPaths.section(id, 'overview'),
    'AWS::DynamoDB::GlobalTable': (name) => dynamodbPaths.table(name),
    'AWS::DynamoDB::Table': (name) => dynamodbPaths.table(name),
    'AWS::EC2::EgressOnlyInternetGateway': (id) => egressOnlyGatewayPaths.details(id),
    'AWS::EC2::Instance': ec2Paths.instance,
    'AWS::EC2::InternetGateway': (id) => vpcPaths.internetGateway(id),
    'AWS::EC2::LaunchTemplate': ec2Paths.launchTemplate,
    'AWS::EC2::NatGateway': (id) => natGatewayPaths.details(id),
    'AWS::EC2::NetworkAcl': (id) => networkAclPaths.details(id),
    'AWS::EC2::NetworkInterface': (id) => ec2Paths.networkInterface(id),
    'AWS::EC2::RouteTable': (id) => vpcPaths.routeTable(id),
    'AWS::EC2::SecurityGroup': ec2Paths.securityGroup,
    'AWS::EC2::Subnet': (id) => vpcPaths.subnet(id),
    'AWS::EC2::VPC': (id) => vpcPaths.vpc(id),
    'AWS::EC2::VPCEndpoint': (id) => endpointPaths.details(id),
    'AWS::EC2::Volume': ec2Paths.volume,
    'AWS::ECR::Repository': (name) => ecrPaths.repository(name),
    'AWS::ECS::Cluster': (name) => ecsPaths.cluster(name),
    'AWS::ECS::TaskDefinition': afterArnPart(':task-definition/', ecsPaths.taskDefinition),
    'AWS::ElasticLoadBalancingV2::LoadBalancer': loadBalancerHref,
    'AWS::ElasticLoadBalancingV2::TargetGroup': nameInPath(':targetgroup/', ec2Paths.targetGroup),
    'AWS::Events::ApiDestination': eventbridgePaths.apiDestination,
    'AWS::Events::Archive': eventbridgePaths.archive,
    'AWS::Events::Connection': eventbridgePaths.connection,
    'AWS::Events::EventBus': (name) => eventbridgePaths.eventBus(name),
    'AWS::IAM::Group': (name) => iamPaths.group(name),
    'AWS::IAM::ManagedPolicy': (arn) => iamPaths.policy(arn),
    'AWS::IAM::Role': (name) => iamPaths.role(name),
    'AWS::IAM::User': (name) => iamPaths.user(name),
    'AWS::KMS::Key': kmsPaths.customerKey,
    'AWS::Kinesis::Stream': (name) => kinesisPaths.stream(name),
    'AWS::Kinesis::StreamConsumer': (arn) => resourceHref(arn),
    'AWS::KinesisFirehose::DeliveryStream': (name) => firehosePaths.stream(name),
    'AWS::Lambda::Alias': functionPart(lambdaPaths.alias),
    'AWS::Lambda::Function': (name) => lambdaPaths.function(name),
    'AWS::Lambda::Version': functionPart((name, version) => lambdaPaths.version(name, version)),
    'AWS::Logs::LogGroup': cloudwatchPaths.logGroup,
    'AWS::Pipes::Pipe': eventbridgePaths.pipe,
    'AWS::RDS::DBCluster': rdsPaths.cluster,
    'AWS::RDS::DBInstance': rdsPaths.instance,
    'AWS::RDS::DBSubnetGroup': rdsPaths.subnetGroup,
    'AWS::Route53::CidrCollection': route53Paths.cidrCollection,
    'AWS::Route53::HealthCheck': (id) => route53Paths.healthCheck(id),
    'AWS::Route53::HostedZone': route53Paths.hostedZone,
    'AWS::S3::Bucket': (name) => s3Paths.bucket(name),
    'AWS::SNS::Subscription': snsPaths.subscription,
    'AWS::SNS::Topic': snsPaths.topic,
    'AWS::SQS::Queue': (url) => sqsPaths.queue(lastSegment(url, '/')),
    'AWS::SSM::Parameter': (name) => ssmPaths.parameter(name),
    'AWS::Scheduler::ScheduleGroup': eventbridgePaths.scheduleGroup,
    'AWS::SecretsManager::Secret': (arn) => resourceHref(arn),
    'AWS::StepFunctions::StateMachine': (arn) => resourceHref(arn),
    'AWS::StepFunctions::StateMachineAlias': stateMachinePart(stepFunctionsPaths.alias),
    'AWS::StepFunctions::StateMachineVersion': stateMachinePart(stepFunctionsPaths.version),
    'AWS::WAFv2::IPSet': wafResource(wafPaths.ipSet),
    'AWS::WAFv2::LoggingConfiguration': wafLoggingHref,
    'AWS::WAFv2::RegexPatternSet': wafResource(wafPaths.regexPatternSet),
    'AWS::WAFv2::RuleGroup': wafResource((key) => wafPaths.ruleGroup(key)),
    'AWS::WAFv2::WebACL': wafResource((key) => wafPaths.webAcl(key)),
  } satisfies Record<string, FindPage>),
);

/** The Playground page of a resource of a stack, or null without one or once it is deleted. */
export function stackResourceHref({
  type,
  physicalId,
  status,
}: Pick<StackResource, 'type' | 'physicalId' | 'status'>): string | null {
  // The page of a nested stack outlives it
  const isGone = status === 'DELETE_COMPLETE' && type !== 'AWS::CloudFormation::Stack';
  if (!physicalId || isGone) return null;
  return PAGES.get(type)?.(physicalId) ?? null;
}
