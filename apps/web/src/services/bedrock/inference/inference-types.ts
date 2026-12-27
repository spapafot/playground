import type { ApiError } from '../../../api/client';

/** Shapes the inference routes return (apps/api/src/services/bedrock/inference). */

export type InferenceProfileType = 'SYSTEM_DEFINED' | 'APPLICATION';

export interface InferenceProfileModel {
  modelArn: string;
  modelId: string;
  region: string;
}

export interface InferenceProfile {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  type: string | null;
  models: InferenceProfileModel[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateInferenceProfileInput {
  name: string;
  description?: string;
  copyFrom: string;
  tags: Record<string, string>;
}

/** The API's names: "default" routers come with Bedrock, "custom" ones are configured. */
export type PromptRouterType = 'default' | 'custom';

export interface PromptRouter {
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  type: string | null;
  modelArns: string[];
  fallbackModelArn: string | null;
  responseQualityDifference: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreatePromptRouterInput {
  name: string;
  description?: string;
  modelArns: string[];
  fallbackModelArn: string;
  responseQualityDifference: number;
}

export type CommitmentTerm = 'OneMonth' | 'SixMonths';

export interface ProvisionedThroughput {
  arn: string;
  name: string;
  status: string | null;
  failureMessage: string | null;
  modelArn: string;
  modelUnits: number;
  /** Null without a commitment. */
  commitmentTerm: string | null;
  commitmentEndsAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PurchaseProvisionedThroughputInput {
  name: string;
  modelId: string;
  modelUnits: number;
  commitmentTerm: CommitmentTerm;
  tags: Record<string, string>;
}

export type ModelInvocationType = 'InvokeModel' | 'Converse';

export interface BatchInferenceRecordCounts {
  total: number;
  processed: number;
  success: number;
  error: number;
}

export interface BatchInferenceJob {
  arn: string;
  id: string;
  name: string;
  modelId: string;
  roleArn: string | null;
  status: string | null;
  message: string | null;
  invocationType: string | null;
  inputS3Uri: string | null;
  inputFormat: string | null;
  outputS3Uri: string | null;
  submitTime: string | null;
  lastModifiedTime: string | null;
  endTime: string | null;
  timeoutHours: number | null;
  expirationTime: string | null;
  records: BatchInferenceRecordCounts | null;
}

export interface CreateBatchInferenceJobInput {
  jobName: string;
  modelId: string;
  invocationType: ModelInvocationType;
  inputS3Uri: string;
  outputS3Uri: string;
  roleArn: string;
  timeoutHours?: number;
}

/** What a delete or stop of several resources reports. */
export interface BatchActionResult {
  succeeded: string[];
  failures: { id: string; error: ApiError }[];
}
