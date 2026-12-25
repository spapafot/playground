export interface RestModel {
  id: string;
  name: string;
  description: string | null;
  contentType: string;
  /** The JSON schema (draft 4) as API Gateway stores it. */
  schema: string;
}

export interface CreateModelInput {
  name: string;
  description: string;
  contentType: string;
  schema: string;
}

/** Only the fields that change. */
export interface UpdateModelInput {
  description?: string;
  schema?: string;
}
