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
}

export interface CreateApiKeyInput {
  name: string;
  apiKey: string;
}

export interface UpdateApiKeyInput {
  apiKey: string;
  /** From the API key that the page was opened with. */
  loaded: Pick<ApiKey, 'updatedAt'>;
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
