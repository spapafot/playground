import { type TagDraft } from '../../../../utils/tags';
import { validateBedrockTags } from '../../components/bedrock-tags';
import type { ModelSelection } from '../../components/model-selection';

export const MAX_PROFILE_NAME_LENGTH = 50;
export const MAX_DESCRIPTION_LENGTH = 200;
// The console allows letters, numbers, "_" and "-"; the API also refuses two separators in a row
const PROFILE_NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
// Bedrock's pattern for inference profile and prompt router descriptions
const DESCRIPTION_PATTERN = /^([0-9a-zA-Z:.][ _-]?)+$/;

export const PROFILE_NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters.';

export interface ProfileFormValues {
  name: string;
  description: string;
  model: ModelSelection | null;
  tags: TagDraft[];
}

export interface ProfileFormErrors {
  name: string | null;
  description: string | null;
  model: string | null;
  tags: Array<string | null>;
}

export function validateProfileName(name: string): string | null {
  if (!name) return 'Enter a name.';
  if (name.length > MAX_PROFILE_NAME_LENGTH || !PROFILE_NAME_PATTERN.test(name)) {
    return PROFILE_NAME_CONSTRAINT;
  }
  return null;
}

/** Shared with the prompt router form: both descriptions follow the same Bedrock pattern. */
export function validateDescription(description: string): string | null {
  if (!description) return null;
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return 'The description can have up to 200 characters.';
  }
  if (!DESCRIPTION_PATTERN.test(description)) {
    return 'Use letters, numbers, colons and periods, separated by single spaces, hyphens or underscores.';
  }
  return null;
}

export function validateProfileForm(values: ProfileFormValues): ProfileFormErrors {
  return {
    name: validateProfileName(values.name),
    description: validateDescription(values.description),
    model: values.model ? null : 'Select a model.',
    tags: validateBedrockTags(values.tags),
  };
}

export function hasProfileFormErrors(errors: ProfileFormErrors): boolean {
  return (
    errors.name !== null ||
    errors.description !== null ||
    errors.model !== null ||
    errors.tags.some((error) => error !== null)
  );
}
