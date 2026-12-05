/** Shapes the shared Bedrock routes return (apps/api/src/services/bedrock/shared). */

export interface FoundationModel {
  modelId: string;
  modelArn: string;
  modelName: string;
  providerName: string;
  inputModalities: string[];
  outputModalities: string[];
  responseStreamingSupported: boolean | null;
  customizationsSupported: string[];
  inferenceTypesSupported: string[];
  lifecycleStatus: string | null;
}

export interface SystemInferenceProfile {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  /** The foundation model ARNs the profile routes to, one per Region. */
  modelArns: string[];
}

export interface ModelOptions {
  models: FoundationModel[];
  inferenceProfiles: SystemInferenceProfile[];
}
