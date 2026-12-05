import type { ModelOptions } from '../../bedrock-types';
import {
  type ModelSelection,
  profilesForModel,
  supportsOnDemand,
  toModelSelection,
} from '../../components/model-selection';
import { hasTextOutput } from '../catalog-format';

/**
 * The selection for a ?modelId= link: a foundation model (on-demand, or its first system
 * profile) or a system inference profile, by id or ARN. Null when the catalog has no such model
 * or the model does not generate text, which Converse needs.
 */
export function selectionForModelId(modelId: string, options: ModelOptions): ModelSelection | null {
  const profile = options.inferenceProfiles.find(
    (candidate) => candidate.id === modelId || candidate.arn === modelId,
  );
  if (profile) {
    const profileModel = options.models.find(
      (model) => hasTextOutput(model) && profilesForModel(model, [profile]).length > 0,
    );
    return profileModel ? toModelSelection(profileModel, profile) : null;
  }
  const model = options.models.find(
    (candidate) => candidate.modelId === modelId || candidate.modelArn === modelId,
  );
  if (!model || !hasTextOutput(model)) return null;
  if (supportsOnDemand(model)) return toModelSelection(model, null);
  const firstProfile = profilesForModel(model, options.inferenceProfiles)[0];
  return firstProfile ? toModelSelection(model, firstProfile) : null;
}
