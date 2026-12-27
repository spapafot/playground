import { type TagDraft, toTagMap } from '../../../../../utils/tags';
import { validateBedrockTags } from '../../../components/bedrock-tags';
import {
  type KmsKeyDraft,
  toKmsKeyArn,
  validateKmsKeyDraft,
} from '../../../components/kms-key-draft';
import { validateName } from '../project-form';
import type { CreateLibraryInput } from './library-types';

const MAX_DESCRIPTION_LENGTH = 300;
export const DESCRIPTION_CONSTRAINT = 'The description can have up to 300 characters.';

export interface LibraryFormValues {
  name: string;
  description: string;
  encryptionKey: KmsKeyDraft;
  tags: TagDraft[];
}

export function validateDescription(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : null;
}

export function validateLibraryForm({ name, description, encryptionKey, tags }: LibraryFormValues) {
  return {
    name: validateName(name, 'library'),
    description: validateDescription(description),
    encryptionKey: validateKmsKeyDraft(encryptionKey),
    tags: validateBedrockTags(tags),
  };
}

export function toCreateLibraryInput(values: LibraryFormValues): CreateLibraryInput {
  return {
    name: values.name,
    description: values.description.trim() || undefined,
    kmsKeyArn: toKmsKeyArn(values.encryptionKey),
    tags: toTagMap(values.tags),
  };
}
