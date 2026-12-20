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

export type HttpAuthorizerInput =
  | {
      type: 'JWT';
      name: string;
      identitySource: string;
      issuer: string;
      audiences: string[];
    }
  | {
      type: 'REQUEST';
      name: string;
      functionArn: string;
      grantPermission: boolean;
      payloadFormatVersion: '1.0' | '2.0';
      simpleResponses: boolean;
      identitySources: string[];
      resultTtlInSeconds: number;
    };

export type RouteAuthorizationType = 'NONE' | 'AWS_IAM' | 'JWT' | 'CUSTOM';

export interface RouteAuthorizationInput {
  authorizationType: RouteAuthorizationType;
  authorizerId: string | null;
  scopes: string[];
}
