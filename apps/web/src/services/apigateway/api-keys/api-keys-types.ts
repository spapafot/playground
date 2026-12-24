export interface ApiKey {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  createdDate: string | null;
  lastUpdatedDate: string | null;
  tags: Record<string, string>;
}

export interface ApiKeyDetail extends ApiKey {
  value: string | null;
}

export interface CreateApiKeyInput {
  name: string;
  description: string;
  enabled: boolean;
  /** Left out to let API Gateway generate the value. */
  value?: string;
  tags: Record<string, string>;
}

/** Only the settings that change. */
export interface UpdateApiKeyInput {
  name?: string;
  description?: string;
  enabled?: boolean;
}

export interface ImportApiKeysInput {
  csv: string;
  failOnWarnings: boolean;
}

export interface ImportApiKeysResult {
  ids: string[];
  warnings: string[];
}
