import type { TagDraft } from '../../../../utils/tags';
import type { FoundationModel } from '../../bedrock-types';
import { validateBedrockTags } from '../../components/bedrock-tags';
import type { ModelSelection } from '../../components/model-selection';
import type { CommitmentTerm } from '../inference-types';

const MAX_NAME_LENGTH = 63;
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
const WHOLE_NUMBER = /^\d+$/;

export const THROUGHPUT_NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen), one separator at a time. The name can have up to 63 characters.';

export interface PurchaseFormValues {
  name: string;
  model: ModelSelection | null;
  commitmentTerm: CommitmentTerm | null;
  modelUnits: string;
  tags: TagDraft[];
}

export interface PurchaseFormErrors {
  name: string | null;
  model: string | null;
  commitmentTerm: string | null;
  modelUnits: string | null;
  tags: Array<string | null>;
}

/** The form's values once they are complete. */
export interface Purchase {
  name: string;
  model: FoundationModel;
  commitmentTerm: CommitmentTerm;
  modelUnits: number;
}

export function canBeProvisioned(model: FoundationModel): boolean {
  return model.inferenceTypesSupported.includes('PROVISIONED');
}

function validateName(name: string): string | null {
  if (!name) return 'Enter a name.';
  return name.length <= MAX_NAME_LENGTH && NAME_PATTERN.test(name)
    ? null
    : THROUGHPUT_NAME_CONSTRAINT;
}

export function validatePurchase(values: PurchaseFormValues): PurchaseFormErrors {
  const isWholeNumber = WHOLE_NUMBER.test(values.modelUnits) && Number(values.modelUnits) > 0;
  return {
    name: validateName(values.name),
    model: values.model ? null : 'Select a model.',
    commitmentTerm: values.commitmentTerm ? null : 'Select a commitment term.',
    modelUnits: isWholeNumber ? null : 'Enter a whole number of 1 or more.',
    tags: validateBedrockTags(values.tags),
  };
}

export function toPurchase({
  name,
  model,
  commitmentTerm,
  modelUnits,
}: PurchaseFormValues): Purchase | null {
  if (!model || !commitmentTerm) return null;
  return { name, model: model.model, commitmentTerm, modelUnits: Number(modelUnits) };
}
