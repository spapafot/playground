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

export type Tags = Record<string, string>;

/** The body of every PUT .../tags. */
export interface SaveTagsInput {
  tags: Tags;
  /** The tags the dialog was opened with: only what the user changed in them is saved. */
  loaded: Tags;
}

export type SearchType = 'HYBRID' | 'SEMANTIC';

/** How a knowledge base is searched; what is left out takes the default of Bedrock. */
/** A metadata value in a filter. */
export type FilterScalar = string | number | boolean;

export interface RetrievalSettings {
  numberOfResults?: number;
  searchType?: SearchType;
  filter?: { key: string; operator: string; value: FilterScalar | FilterScalar[] };
}
