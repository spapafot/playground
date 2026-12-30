import { EmulatorUnreachableError } from './connection.js';

export interface ApiError {
  status: 400 | 403 | 404 | 409 | 429 | 500 | 501 | 503;
  code: string;
  message: string;
}

const NETWORK_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EPIPE',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_SIGNATURE_FAILURE',
]);

const NOT_IMPLEMENTED_STATUS = 501;
// 429 is a throttled request, for example an invoke of a function with no concurrency left
const PASS_THROUGH_STATUSES = new Set<number>([400, 403, 404, 409, 429]);

// Several services (SQS, DynamoDB, EventBridge) answer 400 for a missing or busy resource, so
// the status is taken from the error name to give the web one way to detect these cases
const STATUS_BY_ERROR_NAME = new Map<string, ApiError['status']>([
  ['ResourceNotFoundException', 404],
  ['NotFoundException', 404],
  ['NotFound', 404],
  ['NoSuchBucket', 404],
  ['NoSuchKey', 404],
  ['AWS.SimpleQueueService.NonExistentQueue', 404],
  ['QueueDoesNotExist', 404],
  ['ResourceInUseException', 409],
  ['ResourceAlreadyExistsException', 409],
  ['InvalidPlacementGroup.Unknown', 404],
  ['VolumeInUse', 409],
  ['InvalidIPAddress.InUse', 409],
  ['ResourceInUse', 409],
  ['DependencyViolation', 409],
  ['InvalidLaunchTemplateName.AlreadyExistsException', 409],
  // VPC: an overlapping subnet block, a second association, a detach from the wrong VPC
  ['InvalidSubnet.Conflict', 409],
  ['Resource.AlreadyAssociated', 409],
  ['Gateway.NotAttached', 409],
  // Auto Scaling
  ['AlreadyExistsFault', 409],
  ['ResourceInUseFault', 409],
  // Cognito user pools answer 400 for these; DuplicateProviderException matches the pattern below
  ['UsernameExistsException', 409],
  ['GroupExistsException', 409],
  ['AliasExistsException', 409],
  ['TermsExistsException', 409],
  ['ManagedLoginBrandingExistsException', 409],
  // ECR answers 400 for these
  ['RepositoryAlreadyExistsException', 409],
  ['RepositoryNotEmptyException', 409],
  ['ImageAlreadyExistsException', 409],
  ['ImageTagAlreadyExistsException', 409],
  ['PullThroughCacheRuleAlreadyExistsException', 409],
  ['TemplateAlreadyExistsException', 409],
  // The Bedrock control plane answers 400 for duplicate names and stale definition hashes;
  // bedrock-agent and data automation already answer 409
  ['ConflictException', 409],
  // Secrets Manager answers 400 for a duplicate secret name
  ['ResourceExistsException', 409],
  // Parameter Store answers 400 for a taken parameter name
  ['ParameterAlreadyExists', 409],
  // RDS names this one without "s", so the AlreadyExistsFault pattern below misses it
  ['SubscriptionAlreadyExistFault', 409],
  // KMS answers 400 for a taken alias and for a change the key's state does not allow (a key
  // pending deletion, for example), although its model declares 409 for both
  ['AlreadyExistsException', 409],
  ['KMSInvalidStateException', 409],
  // Lightsail answers 400 for an action the resource's state does not allow (reboot a stopped
  // instance, detach a disk from a running one, attach an attached static IP)
  ['OperationFailureException', 409],
  // ECS answers 400 for a change to a service that is being deleted or already updating
  ['ServiceNotActiveException', 409],
  ['UpdateInProgressException', 409],
  // Amplify: LimitExceededException is HTTP 429, and UnauthorizedException (HTTP 401) is a bucket
  // policy that does not let Amplify read a deployment's S3 source
  ['LimitExceededException', 400],
  ['UnauthorizedException', 403],
  // WAFv2 answers 400 for these
  ['WAFDuplicateItemException', 409],
  ['WAFAssociatedItemException', 409],
  ['WAFOptimisticLockException', 409],
  ['WAFNonexistentItemException', 404],
  ['WAFUnavailableEntityException', 404],
  // Step Functions answers 400 for these
  ['StateMachineDoesNotExist', 404],
  ['ExecutionDoesNotExist', 404],
  ['StateMachineAlreadyExists', 409],
  ['StateMachineDeleting', 409],
  ['ExecutionAlreadyExists', 409],
  ['ExecutionNotRedrivable', 409],
  // Route 53 answers 400 for these
  ['HostedZoneNotEmpty', 409],
  ['CidrCollectionAlreadyExistsException', 409],
  ['CidrCollectionInUseException', 409],
]);

// RDS faults that collide with the resource's current state (InvalidDBInstanceStateFault,
// InvalidDBSubnetGroupStateFault); the emulator answers 400
const INVALID_STATE_FAULT = /^Invalid\w*StateFault$/;

// EC2 and ELB answer 400 with names that follow a pattern (InvalidVolume.NotFound,
// LoadBalancerNotFound, InvalidGroup.Duplicate, DuplicateTargetGroupName). RDS answers 400 for
// DBInstanceAlreadyExistsFault and DBSubnetGroupAlreadyExistsFault, and 404 for *NotFoundFault
function statusForNamePattern(errorName: string): ApiError['status'] | undefined {
  if (
    errorName.endsWith('NotFound') ||
    errorName.endsWith('NotFoundException') ||
    errorName.endsWith('NotFoundFault')
  ) {
    return 404;
  }
  if (errorName.endsWith('.Duplicate') || errorName.startsWith('Duplicate')) return 409;
  if (errorName.endsWith('AlreadyExistsFault') || INVALID_STATE_FAULT.test(errorName)) return 409;
  return undefined;
}

interface AwsLikeError {
  name?: string;
  message?: string;
  code?: string;
  $metadata?: { httpStatusCode?: number };
}

// Bedrock prompt routers and AgentCore OAuth2 credential providers answer a duplicate name
// with a 400 ValidationException "... already exists"
const ALREADY_EXISTS_MESSAGE = /already exists/i;
// Lightsail answers a taken name with a 400 InvalidInputException worded per resource: "Some
// names are already in use", "... already exists", "... already names a certificate ...",
// "... is already an entry of domain ..." (a duplicate DNS record)
const LIGHTSAIL_NAME_TAKEN_MESSAGE = /already (exists|in use|names|an entry)/i;
// ...and a few state conflicts the same way: "Bucket is not empty", "already holds 2 access
// keys", "has already been updated within this monthly ... billing cycle", "is pending: bucket
// access can be set only ...", "LoadBalancer is in use: ...", "already has the 2 certificates"
const LIGHTSAIL_STATE_CONFLICT_MESSAGE =
  /is not empty|already holds \d+ access keys|has already been updated|is pending:|is in use|already has the \d+ certificates/i;

// GetContainerServiceDeployments answers a missing service with a 400 InvalidInputException
const LIGHTSAIL_NOT_FOUND_MESSAGE = /^Resource with name ".*" does not exist/;

// ECS answers 400 for a cluster that still holds services, tasks or instances
// (ClusterContainsServicesException), and a ClientException or InvalidParameterException, not a
// NotFound name, for a task definition or task that does not exist
const ECS_CLUSTER_NOT_EMPTY = /^ClusterContains\w+Exception$/;
const ECS_NOT_FOUND_MESSAGE =
  /^(Unable to describe task definition|TaskDefinition not found|The referenced task was not found)/i;

function ecsStatus(errorName: string, message: string): ApiError['status'] | undefined {
  if (ECS_CLUSTER_NOT_EMPTY.test(errorName)) return 409;
  const isEcsClientError =
    errorName === 'ClientException' || errorName === 'InvalidParameterException';
  if (isEcsClientError && ECS_NOT_FOUND_MESSAGE.test(message)) return 404;
  return undefined;
}

// Amplify answers 400 BadRequestException for a taken branch name ("... already exists for the
// app ..."), for a deployment while the branch's last job is unfinished ("The last
// job(deployment) <n> was not finished, ...") and for StopJob on a finished job ("... is already
// in a terminal state.")
const AMPLIFY_CONFLICT_MESSAGE = /already exists|was not finished|already in a terminal state/i;

function isLightsailConflict(errorName: string, message: string): boolean {
  return (
    errorName === 'InvalidInputException' &&
    (LIGHTSAIL_NAME_TAKEN_MESSAGE.test(message) || LIGHTSAIL_STATE_CONFLICT_MESSAGE.test(message))
  );
}

function statusFor(errorName: string, httpStatusCode: number, message: string): ApiError['status'] {
  if (errorName === 'ValidationException' && ALREADY_EXISTS_MESSAGE.test(message)) return 409;
  if (isLightsailConflict(errorName, message)) return 409;
  if (errorName === 'InvalidInputException' && LIGHTSAIL_NOT_FOUND_MESSAGE.test(message))
    return 404;
  if (errorName === 'BadRequestException' && AMPLIFY_CONFLICT_MESSAGE.test(message)) return 409;
  const ecsNamedStatus = ecsStatus(errorName, message);
  if (ecsNamedStatus !== undefined) return ecsNamedStatus;
  const namedStatus = STATUS_BY_ERROR_NAME.get(errorName) ?? statusForNamePattern(errorName);
  if (namedStatus !== undefined) return namedStatus;
  if (PASS_THROUGH_STATUSES.has(httpStatusCode)) return httpStatusCode as ApiError['status'];
  return httpStatusCode < 500 ? 400 : 500;
}

export function toApiError(error: unknown): ApiError {
  const candidate = (typeof error === 'object' && error !== null ? error : {}) as AwsLikeError;
  const message = candidate.message ?? 'Unexpected error.';

  if (error instanceof EmulatorUnreachableError) {
    return { status: 503, code: 'EMULATOR_UNREACHABLE', message };
  }
  if (candidate.code && NETWORK_ERROR_CODES.has(candidate.code)) {
    return {
      status: 503,
      code: 'EMULATOR_UNREACHABLE',
      message: `Cannot reach the emulator: ${message}`,
    };
  }

  const httpStatusCode = candidate.$metadata?.httpStatusCode;
  // The emulator answers 501 NotImplemented for operations it models but does not implement
  if (httpStatusCode === NOT_IMPLEMENTED_STATUS || candidate.name === 'NotImplemented') {
    return {
      status: 501,
      code: 'UNSUPPORTED',
      message: 'This operation is not supported by the emulator.',
    };
  }

  if (httpStatusCode !== undefined && candidate.name) {
    return {
      status: statusFor(candidate.name, httpStatusCode, message),
      code: candidate.name,
      message,
    };
  }

  return { status: 500, code: 'InternalError', message };
}
