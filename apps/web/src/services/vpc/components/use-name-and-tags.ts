import { useState } from 'react';

import { type TagDraft, validateTags } from '../../../utils/tags';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** EC2 tag values, the Name tag included, have up to 256 characters. */
const MAX_NAME_LENGTH = 256;
const NAME_TOO_LONG = 'The name can be up to 256 characters long.';
const NAME_TAG_KEY = 'Name';
const NAME_TAG_IN_TAGS = 'Enter the name in the Name tag field.';

export interface NameAndTags {
  name: string;
  setName: (name: string) => void;
  tags: TagDraft[];
  setTags: (tags: TagDraft[]) => void;
  nameError: string | undefined;
  /** One entry per tag row, as TagsEditor takes them. */
  tagErrors: Array<string | null>;
  isValid: boolean;
  /** What the create routes take: the name apart from the other tags. */
  toInput: () => { name?: string; tags: Ec2Tag[] };
}

/** The "Name tag" field and the "Tags - optional" container of a create form. */
export function useNameAndTags(): NameAndTags {
  const [name, setName] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const nameError = name.trim().length > MAX_NAME_LENGTH ? NAME_TOO_LONG : undefined;
  const tagErrors = validateTags(tags).map(
    (error, index) => error ?? (tags[index]?.key.trim() === NAME_TAG_KEY ? NAME_TAG_IN_TAGS : null),
  );
  return {
    name,
    setName,
    tags,
    setTags,
    nameError,
    tagErrors,
    isValid: nameError === undefined && tagErrors.every((error) => error === null),
    toInput: () => ({
      name: name.trim() || undefined,
      tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
    }),
  };
}
