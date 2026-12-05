import type { FoundationModel, SystemInferenceProfile } from '../bedrock-types';

/** What the "Select model" modal hands back. */
export interface ModelSelection {
  model: FoundationModel;
  /** The system inference profile chosen under "3. Inference", or null for on-demand. */
  inferenceProfile: SystemInferenceProfile | null;
  /** The id to call the model with: the profile id, or the model id for on-demand. */
  invocationId: string;
  /** The ARN that names the same choice (profile ARN or model ARN). */
  invocationArn: string;
}

export const ON_DEMAND_OPTION = 'on-demand';

/** The system profiles that route to a model, matched on the model id in each Region ARN. */
export function profilesForModel(
  model: FoundationModel,
  profiles: readonly SystemInferenceProfile[],
): SystemInferenceProfile[] {
  return profiles.filter((profile) =>
    profile.modelArns.some((arn) => arn.endsWith(`/${model.modelId}`)),
  );
}

export function supportsOnDemand(model: FoundationModel): boolean {
  return model.inferenceTypesSupported.includes('ON_DEMAND');
}

export function toModelSelection(
  model: FoundationModel,
  inferenceProfile: SystemInferenceProfile | null,
): ModelSelection {
  return {
    model,
    inferenceProfile,
    invocationId: inferenceProfile?.id ?? model.modelId,
    invocationArn: inferenceProfile?.arn ?? model.modelArn,
  };
}

/** "Claude 3 Haiku" or "Claude 3 Haiku (US Anthropic Claude 3 Haiku)" for a profile. */
export function formatModelSelection(selection: ModelSelection): string {
  return selection.inferenceProfile
    ? `${selection.model.modelName} (${selection.inferenceProfile.name})`
    : selection.model.modelName;
}

/** The provider the "Select model" modal opens on, as the console does. */
export const DEFAULT_PROVIDER = 'Amazon';

/** "MA" for "Mistral AI", "Z" for "Z.AI": the letters on the tile that stands in for a logo. */
export function providerInitials(providerName: string): string {
  return providerName
    .split(/[\s.\-_]+/)
    .filter((word) => word !== '')
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/**
 * Whether a model matches the modal's "Find available models and inference" text: its name,
 * ID or provider, or the name or ID of a system inference profile that routes to it.
 */
export function matchesModelSearch(
  model: FoundationModel,
  profiles: readonly SystemInferenceProfile[],
  searchText: string,
): boolean {
  const wanted = searchText.trim().toLowerCase();
  if (wanted === '') return true;
  const candidates = [
    model.modelName,
    model.modelId,
    model.providerName,
    ...profilesForModel(model, profiles).flatMap((profile) => [profile.name, profile.id]),
  ];
  return candidates.some((candidate) => candidate.toLowerCase().includes(wanted));
}

const MODALITY_LABELS: Record<string, string> = {
  TEXT: 'Text',
  IMAGE: 'Image',
  VIDEO: 'Video',
  AUDIO: 'Audio',
  SPEECH: 'Speech',
  EMBEDDING: 'Embedding',
};

export function formatModality(modality: string): string {
  return MODALITY_LABELS[modality] ?? modality;
}
