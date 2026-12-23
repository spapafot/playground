import { describe, expect, it } from 'vitest';
import { EmulatorUnreachableError } from './connection.js';
import { toApiError } from './errors.js';

function awsError(name: string, httpStatusCode: number, message = 'failed') {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

describe('toApiError', () => {
  it('should report UNSUPPORTED when the emulator answers 501', () => {
    const error = awsError('NotImplemented', 501);

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 501, code: 'UNSUPPORTED' });
  });

  it('should keep the AWS error name and status for a missing resource', () => {
    const error = awsError('NoSuchBucket', 404, 'The specified bucket does not exist');

    const apiError = toApiError(error);

    expect(apiError).toEqual({
      status: 404,
      code: 'NoSuchBucket',
      message: 'The specified bucket does not exist',
    });
  });

  it.each([
    'ResourceNotFoundException',
    'NotFoundException',
    'NotFound',
    'NoSuchBucket',
    'NoSuchKey',
    'AWS.SimpleQueueService.NonExistentQueue',
    'QueueDoesNotExist',
  ])('should report 404 with the AWS name for %s even when AWS answers 400', (name) => {
    const apiError = toApiError(awsError(name, 400, 'missing'));

    expect(apiError).toEqual({ status: 404, code: name, message: 'missing' });
  });

  it.each([
    'ResourceInUseException',
    'ResourceAlreadyExistsException',
    'UsernameExistsException',
    'GroupExistsException',
    'AliasExistsException',
    'DuplicateProviderException',
    'TermsExistsException',
    'ManagedLoginBrandingExistsException',
    'ResourceExistsException',
  ])('should report 409 with the AWS name for %s', (name) => {
    const apiError = toApiError(awsError(name, 400, 'conflict'));

    expect(apiError).toEqual({ status: 409, code: name, message: 'conflict' });
  });

  it.each([
    'InvalidVolume.NotFound',
    'InvalidInstanceID.NotFound',
    'InvalidLaunchTemplateId.NotFound',
    'LoadBalancerNotFound',
    'TargetGroupNotFound',
    'InvalidPlacementGroup.Unknown',
  ])('should report 404 for the EC2 and ELB missing-resource error %s', (name) => {
    const apiError = toApiError(awsError(name, 400, 'missing'));

    expect(apiError).toEqual({ status: 404, code: name, message: 'missing' });
  });

  it.each([
    'VolumeInUse',
    'InvalidIPAddress.InUse',
    'ResourceInUse',
    'DependencyViolation',
    'InvalidGroup.Duplicate',
    'InvalidKeyPair.Duplicate',
    'DuplicateLoadBalancerName',
    'DuplicateTargetGroupName',
    'DuplicateListener',
    'InvalidLaunchTemplateName.AlreadyExistsException',
    'AlreadyExistsFault',
    'ResourceInUseFault',
  ])('should report 409 for the EC2, ELB and Auto Scaling conflict error %s', (name) => {
    const apiError = toApiError(awsError(name, 400, 'conflict'));

    expect(apiError).toEqual({ status: 409, code: name, message: 'conflict' });
  });

  it.each([
    'InvalidVpcID.NotFound',
    'InvalidSubnetID.NotFound',
    'InvalidRouteTableID.NotFound',
    'InvalidInternetGatewayID.NotFound',
    'InvalidGatewayID.NotFound',
    'InvalidRoute.NotFound',
    'InvalidAssociationID.NotFound',
  ])('should report 404 for the VPC missing-resource error %s', (name) => {
    const apiError = toApiError(awsError(name, 400, 'missing'));

    expect(apiError).toEqual({ status: 404, code: name, message: 'missing' });
  });

  it.each(['InvalidSubnet.Conflict', 'Resource.AlreadyAssociated', 'Gateway.NotAttached'])(
    'should report 409 for the VPC conflict error %s that the emulator answers with 400',
    (name) => {
      const apiError = toApiError(awsError(name, 400, 'conflict'));

      expect(apiError).toEqual({ status: 409, code: name, message: 'conflict' });
    },
  );

  it.each(['InvalidVpc.Range', 'InvalidSubnet.Range'])(
    'should keep 400 for the VPC range error %s',
    (name) => {
      const apiError = toApiError(awsError(name, 400, 'invalid'));

      expect(apiError).toEqual({ status: 400, code: name, message: 'invalid' });
    },
  );

  it.each([
    'RepositoryAlreadyExistsException',
    'RepositoryNotEmptyException',
    'ImageAlreadyExistsException',
    'ImageTagAlreadyExistsException',
    'PullThroughCacheRuleAlreadyExistsException',
    'TemplateAlreadyExistsException',
  ])('should report 409 for the ECR conflict error %s that ECR answers with 400', (name) => {
    const apiError = toApiError(awsError(name, 400, 'conflict'));

    expect(apiError).toEqual({ status: 409, code: name, message: 'conflict' });
  });

  it.each([
    'RepositoryNotFoundException',
    'ImageNotFoundException',
    'RepositoryPolicyNotFoundException',
  ])('should report 404 for the ECR missing-resource error %s', (name) => {
    const apiError = toApiError(awsError(name, 400, 'missing'));

    expect(apiError).toEqual({ status: 404, code: name, message: 'missing' });
  });

  it.each(['InvalidParameterValue', 'InvalidParameterCombination', 'MissingParameter'])(
    'should keep other EC2 client errors such as %s at 400',
    (name) => {
      const apiError = toApiError(awsError(name, 400));

      expect(apiError).toMatchObject({ status: 400, code: name });
    },
  );

  it('should keep UNSUPPORTED ahead of the name mapping when the emulator answers 501', () => {
    const apiError = toApiError(awsError('ResourceNotFoundException', 501));

    expect(apiError).toMatchObject({ status: 501, code: 'UNSUPPORTED' });
  });

  it('should keep a passed-through status for an unmapped error name', () => {
    const apiError = toApiError(awsError('QueueAlreadyExists', 400));

    expect(apiError).toMatchObject({ status: 400, code: 'QueueAlreadyExists' });
  });

  it('should keep 429 for a throttled request', () => {
    const error = awsError('TooManyRequestsException', 429, 'Rate Exceeded.');

    const apiError = toApiError(error);

    expect(apiError).toEqual({
      status: 429,
      code: 'TooManyRequestsException',
      message: 'Rate Exceeded.',
    });
  });

  it('should fold unlisted client errors into 400', () => {
    const apiError = toApiError(awsError('InvalidRange', 416));

    expect(apiError).toMatchObject({ status: 400, code: 'InvalidRange' });
  });

  it('should report EMULATOR_UNREACHABLE when no emulator session exists', () => {
    const apiError = toApiError(new EmulatorUnreachableError('No emulator session found'));

    expect(apiError).toMatchObject({ status: 503, code: 'EMULATOR_UNREACHABLE' });
  });

  it('should report EMULATOR_UNREACHABLE when the connection is refused', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 503, code: 'EMULATOR_UNREACHABLE' });
  });

  it('should report InternalError for an unknown failure', () => {
    const apiError = toApiError(new Error('boom'));

    expect(apiError).toEqual({ status: 500, code: 'InternalError', message: 'boom' });
  });

  it('should report 409 for a ValidationException that says the name already exists', () => {
    const error = awsError(
      'ValidationException',
      400,
      'Failed to create the resource because the prompt router with name x already exists.',
    );

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 409, code: 'ValidationException' });
  });

  it('should keep 400 for any other ValidationException', () => {
    const apiError = toApiError(awsError('ValidationException', 400, 'Member must not be null'));

    expect(apiError).toMatchObject({ status: 400, code: 'ValidationException' });
  });

  it('should report 409 for ConflictException even when Bedrock answers 400', () => {
    const apiError = toApiError(awsError('ConflictException', 400, 'already used'));

    expect(apiError).toMatchObject({ status: 409, code: 'ConflictException' });
  });

  it.each(['DBInstanceNotFoundFault', 'DBSnapshotNotFoundFault', 'DBSubnetGroupNotFoundFault'])(
    'should report 404 for the RDS fault %s',
    (name) => {
      const apiError = toApiError(awsError(name, 400, 'missing'));

      expect(apiError).toMatchObject({ status: 404, code: name });
    },
  );

  it.each([
    'DBInstanceAlreadyExistsFault',
    'DBSnapshotAlreadyExistsFault',
    'DBSubnetGroupAlreadyExistsFault',
    'SubscriptionAlreadyExistFault',
    'InvalidDBInstanceStateFault',
    'InvalidDBSubnetGroupStateFault',
    'InvalidDBParameterGroupStateFault',
  ])('should report 409 for the RDS fault %s that the emulator answers with 400', (name) => {
    const apiError = toApiError(awsError(name, 400, 'conflict'));

    expect(apiError).toMatchObject({ status: 409, code: name });
  });

  it('should keep 400 for RDS validation errors', () => {
    const apiError = toApiError(awsError('InvalidParameterCombination', 400, 'bad combination'));

    expect(apiError).toMatchObject({ status: 400, code: 'InvalidParameterCombination' });
  });

  it.each(['AlreadyExistsException', 'KMSInvalidStateException'])(
    'should report 409 for the KMS error %s that the emulator answers with 400',
    (name) => {
      const apiError = toApiError(awsError(name, 400, 'conflict'));

      expect(apiError).toMatchObject({ status: 409, code: name });
    },
  );

  it('should keep 400 for a KMS key that is disabled', () => {
    const apiError = toApiError(awsError('DisabledException', 400, 'is disabled.'));

    expect(apiError).toMatchObject({ status: 400, code: 'DisabledException' });
  });

  it.each([
    'Some names are already in use: lc-ls-key',
    "an instance named 'lc-ls-web' already exists",
    "bucketName 'lc-ls-bucket' is already in use by a bucket; a bucket name must be unique",
    "certificateName 'lc-ls-cert' already names a certificate of this account",
    'A www.example.com A record with target 192.0.2.10 is already an entry of domain example.com',
    'Bucket is not empty: lc-ls-bucket',
    "bucket 'lc-ls-bucket' already holds 2 access keys, the maximum a bucket may have",
    'The bundle of the bucket lc-ls-bucket has already been updated within this monthly cycle.',
    'The instance lc-ls-web is pending: bucket access can be set only for a running instance.',
    'LoadBalancer is in use: lc-ls-lb is the origin of a distribution',
    "load balancer 'lc-ls-lb' already has the 2 certificates one Lightsail load balancer may have",
  ])('should report 409 for the Lightsail InvalidInputException "%s"', (message) => {
    const apiError = toApiError(awsError('InvalidInputException', 400, message));

    expect(apiError).toMatchObject({ status: 409, code: 'InvalidInputException' });
  });

  it('should report 404 for the deployments of a missing Lightsail container service', () => {
    const message = 'Resource with name "lc-none" does not exist.';

    const apiError = toApiError(awsError('InvalidInputException', 400, message));

    expect(apiError).toMatchObject({ status: 404, code: 'InvalidInputException' });
  });

  it('should keep 400 for any other Lightsail InvalidInputException', () => {
    const error = awsError('InvalidInputException', 400, 'sizeInGb must be between 8 and 16384 GB');

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 400, code: 'InvalidInputException' });
  });

  it('should report 409 for a Lightsail OperationFailureException', () => {
    const error = awsError('OperationFailureException', 400, 'The instance lc-ls-web is stopped');

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 409, code: 'OperationFailureException' });
  });

  it.each([
    'ClusterContainsServicesException',
    'ClusterContainsTasksException',
    'ClusterContainsContainerInstancesException',
    'ServiceNotActiveException',
    'UpdateInProgressException',
  ])('should report 409 for the ECS error %s', (errorName) => {
    const apiError = toApiError(awsError(errorName, 400, 'The cluster is in use.'));

    expect(apiError).toMatchObject({ status: 409, code: errorName });
  });

  it.each([
    ['ClientException', 'Unable to describe task definition.'],
    ['ClientException', 'TaskDefinition not found.'],
    ['InvalidParameterException', 'The referenced task was not found'],
  ])('should report 404 for the ECS %s "%s"', (errorName, message) => {
    const apiError = toApiError(awsError(errorName, 400, message));

    expect(apiError).toMatchObject({ status: 404, code: errorName });
  });

  it('should keep 400 for any other ECS ClientException', () => {
    const error = awsError(
      'ClientException',
      400,
      'Fargate requires task definition to have execution role ARN to support ECR images.',
    );

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 400, code: 'ClientException' });
  });

  it.each([
    'Failed to create branch. The branch staging already exists for the app <app id>.',
    'The last job(deployment) 2 was not finished, please wait until it finish or use StopJob ' +
      'operation to cancel it before creating a new deployment.',
    'Unable to cancel job. The given job is already in a terminal state.',
  ])('should report 409 for the Amplify BadRequestException "%s"', (message) => {
    const apiError = toApiError(awsError('BadRequestException', 400, message));

    expect(apiError).toMatchObject({ status: 409, code: 'BadRequestException' });
  });

  it('should keep 400 for any other BadRequestException', () => {
    const apiError = toApiError(
      awsError('BadRequestException', 400, "The s3 sourceUrl must end with '/'"),
    );

    expect(apiError).toMatchObject({ status: 400, code: 'BadRequestException' });
  });

  it('should report 403 for the Amplify UnauthorizedException of a bucket policy', () => {
    const error = awsError(
      'UnauthorizedException',
      401,
      'The bucket policy is either missing or has insufficient permissions for this operation',
    );

    const apiError = toApiError(error);

    expect(apiError).toMatchObject({ status: 403, code: 'UnauthorizedException' });
  });

  it('should report 400 for the Amplify LimitExceededException', () => {
    const apiError = toApiError(awsError('LimitExceededException', 429, 'Too many apps.'));

    expect(apiError).toMatchObject({ status: 400, code: 'LimitExceededException' });
  });

  it.each([
    ['WAFDuplicateItemException', 409],
    ['WAFAssociatedItemException', 409],
    ['WAFNonexistentItemException', 404],
    ['WAFUnavailableEntityException', 404],
  ])('should report %s from WAFv2 as %i', (errorName, status) => {
    const apiError = toApiError(awsError(errorName, 400, 'The web ACL is in use.'));

    expect(apiError).toMatchObject({ status, code: errorName });
  });
});
