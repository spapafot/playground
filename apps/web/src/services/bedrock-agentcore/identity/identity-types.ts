export interface ApiKeySummary {
  name: string;
  arn: string;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Without the key itself: the API answers only where it is stored. */
export interface ApiKey extends ApiKeySummary {
  secretArn: string | null;
  /** MANAGED, or EXTERNAL for a secret that the user keeps in Secrets Manager. */
  secretSource: string | null;
  secretJsonKey: string | null;
  /** Another one after each new value of the secret. Null when the secret does not exist. */
  secretVersionId: string | null;
}

export interface CreateApiKeyInput {
  name: string;
  apiKey: string;
}

export interface UpdateApiKeyInput {
  apiKey: string;
  /** Where the key was when the page was opened. */
  loaded: Pick<ApiKey, 'secretArn' | 'secretJsonKey' | 'secretVersionId'>;
}

export interface WorkloadIdentitySummary {
  name: string;
  arn: string;
}

export interface WorkloadIdentity extends WorkloadIdentitySummary {
  allowedReturnUrls: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateWorkloadIdentityInput {
  name: string;
  allowedReturnUrls: string[];
  tags: Record<string, string>;
}

export interface UpdateWorkloadIdentityInput {
  allowedReturnUrls: string[];
  /** The list that the dialog was opened with. */
  loaded: string[];
}
