import type {
  MethodIntegrationInput,
  RequestValidatorKind,
  RestIntegrationSummary,
} from '../apigateway-types';
import type { MapChanges } from '../map-changes';

export type AuthorizationType = 'NONE' | 'AWS_IAM' | 'CUSTOM' | 'COGNITO_USER_POOLS';
export type PassthroughBehavior = 'WHEN_NO_MATCH' | 'WHEN_NO_TEMPLATES' | 'NEVER';
export type ContentHandling = 'CONVERT_TO_TEXT' | 'CONVERT_TO_BINARY';

export interface MethodRequestInput {
  authorizationType: AuthorizationType;
  authorizerId: string | null;
  authorizationScopes: string[];
  apiKeyRequired: boolean;
  requestValidator: RequestValidatorKind;
  operationName: string;
  /** method.request.<location>.<name> to whether it is required. */
  requestParameters: Record<string, boolean>;
  /** Content type to model name. */
  requestModels: Record<string, string>;
}

/** The authorization that is stored; the API refuses a new one when it is another one by now. */
export interface LoadedAuthorization {
  authorizationType: string;
  authorizerId: string | null;
  authorizationScopes: string[];
}

/** Only the settings that change; the authorization goes as a whole, with the `loaded` one. */
export interface UpdateMethodRequestInput {
  authorization?: Pick<
    MethodRequestInput,
    'authorizationType' | 'authorizerId' | 'authorizationScopes'
  >;
  loaded?: LoadedAuthorization;
  apiKeyRequired?: boolean;
  requestValidator?: RequestValidatorKind;
  operationName?: string;
  requestParameters?: MapChanges<boolean>;
  requestModels?: MapChanges<string>;
}

export interface IntegrationRequestInput {
  integration: MethodIntegrationInput;
  timeoutInMillis: number;
  passthroughBehavior: PassthroughBehavior;
  contentHandling: ContentHandling | null;
  /** integration.request.<location>.<name> to where its value comes from. */
  requestParameters: Record<string, string>;
  requestTemplates: Record<string, string>;
}

/** What API Gateway calls; the API refuses a new one when the stored one is not `loaded`. */
export type IntegrationBackend = Pick<
  RestIntegrationSummary,
  'kind' | 'proxy' | 'httpMethod' | 'uri' | 'connectionId' | 'credentials'
>;

/** Only what changes in the integration request. */
export interface UpdateIntegrationRequestInput {
  integration?: MethodIntegrationInput;
  loaded?: IntegrationBackend | null;
  timeoutInMillis?: number;
  passthroughBehavior?: PassthroughBehavior;
  contentHandling?: ContentHandling | null;
  requestParameters?: MapChanges<string>;
  requestTemplates?: MapChanges<string>;
}

export interface MethodResponseInput {
  headers: Record<string, boolean>;
  models: Record<string, string>;
}

export interface UpdateMethodResponseInput {
  headers?: MapChanges<boolean>;
  models?: MapChanges<string>;
}

export interface IntegrationResponseInput {
  selectionPattern: string;
  contentHandling: ContentHandling | null;
  headerMappings: Record<string, string>;
  templates: Record<string, string>;
}

export interface UpdateIntegrationResponseInput {
  selectionPattern?: string;
  contentHandling?: ContentHandling | null;
  headerMappings?: MapChanges<string>;
  templates?: MapChanges<string>;
}

export interface MethodKey {
  apiId: string;
  resourceId: string;
  httpMethod: string;
}
