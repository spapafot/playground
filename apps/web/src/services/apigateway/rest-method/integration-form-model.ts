import type {
  AwsActionType,
  MethodIntegrationInput,
  RestIntegrationSummary,
} from '../apigateway-types';
import { toFunctionArn, validateFunction, validateHttpUrl } from '../apigateway-format';

export type IntegrationChoice = 'lambda' | 'http' | 'mock' | 'aws' | 'vpc-link';

export interface IntegrationFormValues {
  integrationType: IntegrationChoice;
  lambdaProxy: boolean;
  functionValue: string;
  /** Shared by HTTP and VPC link integrations, as the console's forms are alike. */
  httpProxy: boolean;
  httpEndpointMethod: string;
  endpointUrl: string;
  awsService: string;
  awsSubdomain: string;
  awsMethod: string;
  awsActionType: AwsActionType;
  awsActionValue: string;
  roleArn: string;
  vpcLinkId: string | null;
}

export type IntegrationFormErrors = Partial<
  Record<
    'functionValue' | 'endpointUrl' | 'awsService' | 'awsActionValue' | 'roleArn' | 'vpcLinkId',
    string
  >
>;

/** The AWS service integration URI: arn:aws:apigateway:<region>:[<sub>.]<service>:<type>/<value> */
const AWS_SERVICE_URI_PATTERN =
  /^arn:aws[a-z-]*:apigateway:[a-z0-9-]+:(?:([^:]+)\.)?([a-z0-9-]+):(action|path)\/(.+)$/;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]+$/;
const DEFAULT_AWS_METHOD = 'POST';

/**
 * Service names in AWS service integration URIs that the emulator serves. The console lists
 * every service; Playground lists the ones a deployed API can reach here.
 */
export const AWS_INTEGRATION_SERVICES = [
  { value: 'dynamodb', label: 'DynamoDB' },
  { value: 'events', label: 'EventBridge' },
  { value: 'kinesis', label: 'Kinesis' },
  { value: 'lambda', label: 'Lambda' },
  { value: 's3', label: 'Simple Storage Service (S3)' },
  { value: 'sns', label: 'Simple Notification Service (SNS)' },
  { value: 'sqs', label: 'Simple Queue Service (SQS)' },
  { value: 'states', label: 'Step Functions' },
];

export function createDefaultIntegrationValues(): IntegrationFormValues {
  return {
    integrationType: 'lambda',
    lambdaProxy: true,
    functionValue: '',
    httpProxy: false,
    httpEndpointMethod: 'GET',
    endpointUrl: '',
    awsService: '',
    awsSubdomain: '',
    awsMethod: DEFAULT_AWS_METHOD,
    awsActionType: 'action',
    awsActionValue: '',
    roleArn: '',
    vpcLinkId: null,
  };
}

/** The form values that show an existing integration, for Edit integration request. */
export function integrationValuesFrom(
  integration: RestIntegrationSummary | null,
): IntegrationFormValues {
  const defaults = createDefaultIntegrationValues();
  if (!integration) return { ...defaults, integrationType: 'mock' };
  switch (integration.kind) {
    case 'lambda':
      return {
        ...defaults,
        lambdaProxy: integration.proxy,
        functionValue: integration.functionArn ?? '',
      };
    case 'http':
    case 'vpc-link':
      return {
        ...defaults,
        integrationType: integration.kind,
        httpProxy: integration.proxy,
        httpEndpointMethod: integration.httpMethod ?? defaults.httpEndpointMethod,
        endpointUrl: integration.uri ?? '',
        vpcLinkId: integration.connectionId,
      };
    case 'aws': {
      const match = AWS_SERVICE_URI_PATTERN.exec(integration.uri ?? '');
      return {
        ...defaults,
        integrationType: 'aws',
        awsSubdomain: match?.[1] ?? '',
        awsService: match?.[2] ?? '',
        awsActionType: match?.[3] === 'path' ? 'path' : 'action',
        awsActionValue: match?.[4] ?? '',
        awsMethod: integration.httpMethod ?? DEFAULT_AWS_METHOD,
        roleArn: integration.credentials ?? '',
      };
    }
    default:
      return { ...defaults, integrationType: 'mock' };
  }
}

export function validateIntegration(values: IntegrationFormValues): IntegrationFormErrors {
  const errors: IntegrationFormErrors = {};
  switch (values.integrationType) {
    case 'lambda': {
      const functionError = validateFunction(values.functionValue);
      if (functionError) errors.functionValue = functionError;
      break;
    }
    case 'vpc-link': {
      if (!values.vpcLinkId) errors.vpcLinkId = 'Choose a VPC link.';
      // A VPC link integration names its backend by URL, like an HTTP integration
      const urlError = validateHttpUrl(values.endpointUrl);
      if (urlError) errors.endpointUrl = urlError;
      break;
    }
    case 'http': {
      const urlError = validateHttpUrl(values.endpointUrl);
      if (urlError) errors.endpointUrl = urlError;
      break;
    }
    case 'aws':
      if (!values.awsService) errors.awsService = 'Choose an AWS service.';
      if (!values.awsActionValue.trim()) {
        errors.awsActionValue =
          values.awsActionType === 'action' ? 'Enter an action name.' : 'Enter a path override.';
      }
      if (!ROLE_ARN_PATTERN.test(values.roleArn.trim())) {
        errors.roleArn =
          'Enter the ARN of an IAM role, for example arn:aws:iam::000000000000:role/apigateway-sqs.';
      }
      break;
    default:
      break;
  }
  return errors;
}

export function buildIntegrationInput(values: IntegrationFormValues): MethodIntegrationInput {
  switch (values.integrationType) {
    case 'lambda':
      return {
        type: 'lambda',
        functionArn: toFunctionArn(values.functionValue),
        proxy: values.lambdaProxy,
        // The console adds the permission itself; without it the emulator answers 500
        grantPermission: true,
      };
    case 'http':
      return {
        type: 'http',
        method: values.httpEndpointMethod,
        url: values.endpointUrl.trim(),
        proxy: values.httpProxy,
      };
    case 'vpc-link':
      return {
        type: 'vpc-link',
        method: values.httpEndpointMethod,
        url: values.endpointUrl.trim(),
        proxy: values.httpProxy,
        vpcLinkId: values.vpcLinkId ?? '',
      };
    case 'aws':
      return {
        type: 'aws',
        service: values.awsService,
        subdomain: values.awsSubdomain.trim(),
        method: values.awsMethod,
        actionType: values.awsActionType,
        actionValue: values.awsActionValue.trim(),
        roleArn: values.roleArn.trim(),
      };
    default:
      return { type: 'mock' };
  }
}

/** Proxy integrations pass the response through, so they have no integration responses. */
export function isProxyChoice(values: IntegrationFormValues): boolean {
  if (values.integrationType === 'lambda') return values.lambdaProxy;
  if (values.integrationType === 'http' || values.integrationType === 'vpc-link') {
    return values.httpProxy;
  }
  return false;
}
