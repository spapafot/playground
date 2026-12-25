export interface HttpAuthorizer {
  id: string;
  name: string;
  /** JWT, or REQUEST for a Lambda authorizer. */
  type: 'JWT' | 'REQUEST';
  identitySources: string[];
  issuer: string | null;
  audiences: string[];
  functionArn: string | null;
  payloadFormatVersion: string | null;
  simpleResponses: boolean;
  resultTtlInSeconds: number;
}

interface JwtAuthorizerSettings {
  name: string;
  identitySource: string;
  issuer: string;
  audiences: string[];
}

interface LambdaAuthorizerSettings {
  name: string;
  functionArn: string;
  grantPermission: boolean;
  payloadFormatVersion: '1.0' | '2.0';
  simpleResponses: boolean;
  identitySources: string[];
  resultTtlInSeconds: number;
}

export type HttpAuthorizerInput =
  ({ type: 'JWT' } & JwtAuthorizerSettings) | ({ type: 'REQUEST' } & LambdaAuthorizerSettings);

/** Only the settings that change. */
export type HttpAuthorizerChanges = Partial<JwtAuthorizerSettings & LambdaAuthorizerSettings> & {
  /**
   * The audiences that the form was opened with: one added elsewhere since then stays. The stored
   * identity sources: the API refuses new ones when those are other ones by now.
   */
  loaded?: { audiences?: string[]; identitySources?: string[] };
};

export type RouteAuthorizationType = 'NONE' | 'AWS_IAM' | 'JWT' | 'CUSTOM';

export interface RouteAuthorizationInput {
  authorizationType: RouteAuthorizationType;
  authorizerId: string | null;
  scopes: string[];
  /** What the dialog was opened with. */
  loaded?: { authorizationType: string; authorizerId: string | null; scopes: string[] };
}
