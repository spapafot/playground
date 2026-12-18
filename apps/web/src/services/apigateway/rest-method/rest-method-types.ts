import type { MethodIntegrationInput, RequestValidatorKind } from '../apigateway-types';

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

export interface IntegrationRequestInput {
  integration: MethodIntegrationInput;
  timeoutInMillis: number;
  passthroughBehavior: PassthroughBehavior;
  contentHandling: ContentHandling | null;
  /** integration.request.<location>.<name> to where its value comes from. */
  requestParameters: Record<string, string>;
  requestTemplates: Record<string, string>;
}

export interface MethodResponseInput {
  headers: Record<string, boolean>;
  models: Record<string, string>;
}

export interface IntegrationResponseInput {
  selectionPattern: string;
  contentHandling: ContentHandling | null;
  headerMappings: Record<string, string>;
  templates: Record<string, string>;
}

export interface MethodKey {
  apiId: string;
  resourceId: string;
  httpMethod: string;
}
