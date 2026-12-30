import { matchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../registry';
import { cloudformationPaths } from './cloudformation-paths';
import { stackResourceHref } from './resource-links';

const ACCOUNT = 'us-east-1:000000000000';
const STACK_ID = `arn:aws:cloudformation:${ACCOUNT}:stack/shop-child/1111`;

function href(type: string, physicalId: string | null, status = 'CREATE_COMPLETE') {
  return stackResourceHref({ type, physicalId, status });
}

describe('stackResourceHref', () => {
  it.each([
    [
      'AWS::SQS::Queue',
      `https://127.0.0.1:9297/000000000000/orders.fifo`,
      '/sqs/queues/orders.fifo',
    ],
    ['AWS::S3::Bucket', 'invoices', '/s3/buckets/invoices'],
    ['AWS::DynamoDB::Table', 'orders', '/dynamodb/tables/orders'],
    ['AWS::Lambda::Function', 'resize', '/lambda/functions/resize'],
    [
      'AWS::Lambda::Version',
      `arn:aws:lambda:${ACCOUNT}:function:resize:3`,
      '/lambda/functions/resize/versions/3',
    ],
    [
      'AWS::Lambda::Alias',
      `arn:aws:lambda:${ACCOUNT}:function:resize:live`,
      '/lambda/functions/resize/aliases/live',
    ],
    ['AWS::IAM::Role', 'builder', '/iam/roles/builder'],
    ['AWS::Logs::LogGroup', '/shop/web', '/cloudwatch/log-groups/%2Fshop%2Fweb'],
    ['AWS::KMS::Key', '1234', '/kms/keys/1234'],
    [
      'AWS::ECS::TaskDefinition',
      `arn:aws:ecs:${ACCOUNT}:task-definition/web:7`,
      '/ecs/task-definitions/web/7',
    ],
    [
      'AWS::ElasticLoadBalancingV2::TargetGroup',
      `arn:aws:elasticloadbalancing:${ACCOUNT}:targetgroup/web/50dc`,
      '/ec2/target-groups/web',
    ],
    [
      'AWS::ElasticLoadBalancingV2::LoadBalancer',
      `arn:aws:elasticloadbalancing:${ACCOUNT}:loadbalancer/app/front/50dc`,
      '/ec2/load-balancers/front',
    ],
    ['AWS::EC2::VPC', 'vpc-1', '/vpc/vpcs/vpc-1'],
    ['AWS::EC2::SecurityGroup', 'sg-1', '/ec2/security-groups/sg-1'],
    [
      'AWS::CertificateManager::Certificate',
      `arn:aws:acm:${ACCOUNT}:certificate/1234`,
      '/acm/certificates/1234',
    ],
    ['AWS::SSM::Parameter', '/shop/url', '/ssm/parameters/%2Fshop%2Furl/overview'],
    [
      'AWS::StepFunctions::StateMachine',
      `arn:aws:states:${ACCOUNT}:stateMachine:orders`,
      '/stepfunctions/state-machines/orders',
    ],
    [
      'AWS::StepFunctions::StateMachineVersion',
      `arn:aws:states:${ACCOUNT}:stateMachine:orders:3`,
      '/stepfunctions/state-machines/orders/versions/3',
    ],
    [
      'AWS::StepFunctions::StateMachineAlias',
      `arn:aws:states:${ACCOUNT}:stateMachine:orders:live`,
      '/stepfunctions/state-machines/orders/aliases/live',
    ],
    ['AWS::CloudFormation::Stack', STACK_ID, cloudformationPaths.stack(STACK_ID)],
    [
      'AWS::Kinesis::StreamConsumer',
      `arn:aws:kinesis:${ACCOUNT}:stream/clicks/consumer/reports:1764577800`,
      '/kinesis/data-streams/details/clicks',
    ],
    [
      'AWS::WAFv2::WebACL',
      'shop-acl|1a2b|CLOUDFRONT',
      '/waf/web-acls?webAcl=global%2Fshop-acl%2F1a2b',
    ],
    ['AWS::WAFv2::IPSet', 'office|1a2b|REGIONAL', '/waf/ip-sets/regional/office/1a2b'],
    [
      'AWS::WAFv2::LoggingConfiguration',
      `arn:aws:wafv2:${ACCOUNT}:regional/webacl/shop-acl/1a2b`,
      '/waf/web-acls/regional/shop-acl/1a2b/logging',
    ],
  ])('should lead a resource of the type %s to its page', (type, physicalId, expected) => {
    expect(href(type, physicalId)).toBe(expected);
  });

  it.each([
    ['AWS::Amplify::App', `arn:aws:amplify:${ACCOUNT}:apps/d1`],
    ['AWS::ApiGateway::ApiKey', 'key1'],
    ['AWS::ApiGateway::RestApi', 'api1'],
    ['AWS::ApiGateway::UsagePlan', 'plan1'],
    ['AWS::AutoScaling::AutoScalingGroup', 'web'],
    ['AWS::Bedrock::Guardrail', `arn:aws:bedrock:${ACCOUNT}:guardrail/g1`],
    ['AWS::CloudFormation::Stack', STACK_ID],
    ['AWS::CloudFront::Distribution', 'E1SHOP'],
    ['AWS::CloudFront::OriginAccessControl', 'E1CONTROL'],
    ['AWS::CloudWatch::Alarm', 'errors'],
    ['AWS::CloudWatch::Dashboard', 'shop'],
    ['AWS::Cognito::IdentityPool', 'us-east-1:1111'],
    ['AWS::Cognito::UserPool', 'us-east-1_abc'],
    ['AWS::DynamoDB::GlobalTable', 'orders'],
    ['AWS::EC2::EgressOnlyInternetGateway', 'eigw-1'],
    ['AWS::EC2::Instance', 'i-1'],
    ['AWS::EC2::InternetGateway', 'igw-1'],
    ['AWS::EC2::LaunchTemplate', 'lt-1'],
    ['AWS::EC2::NatGateway', 'nat-1'],
    ['AWS::EC2::NetworkAcl', 'acl-1'],
    ['AWS::EC2::NetworkInterface', 'eni-1'],
    ['AWS::EC2::RouteTable', 'rtb-1'],
    ['AWS::EC2::Subnet', 'subnet-1'],
    ['AWS::EC2::VPCEndpoint', 'vpce-1'],
    ['AWS::EC2::Volume', 'vol-1'],
    ['AWS::ECR::Repository', 'team/web'],
    ['AWS::ECS::Cluster', 'web'],
    ['AWS::Events::ApiDestination', 'orders'],
    ['AWS::Events::Archive', 'orders'],
    ['AWS::Events::Connection', 'orders'],
    ['AWS::Events::EventBus', 'orders'],
    ['AWS::IAM::Group', 'admins'],
    ['AWS::IAM::ManagedPolicy', 'arn:aws:iam::000000000000:policy/read'],
    ['AWS::IAM::User', 'ana'],
    ['AWS::Kinesis::Stream', 'clicks'],
    ['AWS::KinesisFirehose::DeliveryStream', 'clicks'],
    ['AWS::Pipes::Pipe', 'orders'],
    ['AWS::RDS::DBCluster', 'shop'],
    ['AWS::RDS::DBInstance', 'shop'],
    ['AWS::RDS::DBSubnetGroup', 'shop'],
    ['AWS::Route53::CidrCollection', '1a2b'],
    ['AWS::Route53::HealthCheck', '1a2b'],
    ['AWS::Route53::HostedZone', 'Z1SHOP'],
    ['AWS::SNS::Subscription', `arn:aws:sns:${ACCOUNT}:orders:1111`],
    ['AWS::Scheduler::ScheduleGroup', 'nightly'],
    ['AWS::SecretsManager::Secret', `arn:aws:secretsmanager:${ACCOUNT}:secret:db-AbCdEf`],
    ['AWS::WAFv2::IPSet', 'office|1a2b|REGIONAL'],
    ['AWS::WAFv2::LoggingConfiguration', `arn:aws:wafv2:${ACCOUNT}:global/webacl/shop/1a2b`],
    ['AWS::WAFv2::RegexPatternSet', 'paths|1a2b|REGIONAL'],
    ['AWS::WAFv2::RuleGroup', 'shared|1a2b|REGIONAL'],
    ['AWS::WAFv2::WebACL', 'shop-acl|1a2b|REGIONAL'],
  ])('should lead %s to a page that exists', (type, physicalId) => {
    const pathname = (href(type, physicalId) ?? '').split('?')[0] ?? '';

    const patterns = serviceRegistry
      .flatMap(({ routes }) => routes)
      .filter(({ path }) => matchPath(path, pathname))
      .map(({ path }) => path);
    expect(patterns).not.toEqual([]);
  });

  it('should use the ARN where the page needs one', () => {
    const topicArn = `arn:aws:sns:${ACCOUNT}:orders`;

    expect(href('AWS::SNS::Topic', topicArn)).toContain(encodeURIComponent(topicArn));
  });

  it.each([
    ['AWS::Route53::RecordSet', 'www.shop.test'],
    ['AWS::WAFv2::WebACL', 'shop-acl'],
    ['AWS::Events::Rule', 'nightly'],
    ['AWS::Cognito::UserPoolClient', '1h57kf5cpq17m0eml12EXAMPLE'],
    ['AWS::EC2::EIP', '192.0.2.10'],
    ['AWS::Lambda::Version', 'resize'],
    ['AWS::SQS::Queue', null],
  ])('should have no link for %s %s', (type, physicalId) => {
    expect(href(type, physicalId)).toBeNull();
  });

  it('should not lead to a deleted resource, but still to a deleted nested stack', () => {
    expect(href('AWS::S3::Bucket', 'invoices', 'DELETE_COMPLETE')).toBeNull();
    expect(href('AWS::CloudFormation::Stack', STACK_ID, 'DELETE_COMPLETE')).not.toBeNull();
  });
});
