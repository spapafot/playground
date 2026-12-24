export type RestAuthorizerType = 'TOKEN' | 'REQUEST' | 'COGNITO_USER_POOLS';

export interface RestAuthorizer {
  id: string;
  name: string;
  type: string;
  functionArn: string | null;
  credentials: string | null;
  identitySource: string | null;
  identityValidationExpression: string | null;
  resultTtlInSeconds: number | null;
  providerArns: string[];
}

export interface AuthorizerInput {
  name: string;
  type: RestAuthorizerType;
  functionArn: string | null;
  grantPermission: boolean;
  credentials: string | null;
  identitySource: string;
  identityValidationExpression: string;
  resultTtlInSeconds: number;
  providerArns: string[];
}

/** Only the settings that change. */
export type AuthorizerChanges = Partial<AuthorizerInput> & {
  /**
   * The user pools that the form was opened with: one added elsewhere since then stays. The stored
   * identity sources: the API refuses new ones when those are other ones by now.
   */
  loaded?: { providerArns?: string[]; identitySource?: string | null };
};

export interface TestAuthorizerInput {
  headers: Record<string, string>;
  pathWithQueryString?: string;
  stageVariables: Record<string, string>;
}

export interface TestAuthorizerResult {
  clientStatus: number | null;
  latency: number | null;
  log: string;
  principalId: string | null;
  policy: string | null;
  claims: Record<string, string>;
}
