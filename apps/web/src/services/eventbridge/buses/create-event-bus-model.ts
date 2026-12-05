import { type TagDraft, toTagMap } from '../../../utils/tags';
import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge-paths';
import { toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import type { CreateEventBusInput } from '../eventbridge-types';

const MAX_NAME_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 512;
const NAME_CHARACTERS = /^[A-Za-z0-9._-]+$/;
const RESERVED_NAME_PREFIX = 'aws.';

export const NAME_CONSTRAINT_TEXT =
  'Event bus names can have 1 to 256 characters. Valid characters are a-z, A-Z, 0-9, ' +
  'periods (.), hyphens (-) and underscores (_).';
export const DESCRIPTION_CONSTRAINT_TEXT = 'Maximum 512 characters.';

export interface CreateEventBusValues {
  name: string;
  description: string;
  tags: TagDraft[];
}

export interface CreateEventBusErrors {
  name?: string;
  description?: string;
  tagKeys: Record<number, string>;
}

export function createDefaultEventBusValues(): CreateEventBusValues {
  return { name: '', description: '', tags: [] };
}

function validateName(name: string): string | undefined {
  if (!name) return 'Enter an event bus name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Event bus names can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_CHARACTERS.test(name)) {
    return (
      'Event bus names can only contain a-z, A-Z, 0-9, periods (.), hyphens (-) and ' +
      'underscores (_).'
    );
  }
  if (name === DEFAULT_EVENT_BUS_NAME) {
    return 'The name "default" is reserved for the default event bus.';
  }
  if (name.startsWith(RESERVED_NAME_PREFIX)) return 'Event bus names can\'t start with "aws.".';
  return undefined;
}

export function validateCreateEventBus(values: CreateEventBusValues): CreateEventBusErrors {
  const description =
    values.description.length > MAX_DESCRIPTION_LENGTH
      ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
      : undefined;
  return {
    name: validateName(values.name.trim()),
    description,
    tagKeys: toKeyErrors(validateEventBridgeTags(values.tags)),
  };
}

export function hasCreateEventBusErrors(values: CreateEventBusValues): boolean {
  const errors = validateCreateEventBus(values);
  return (
    errors.name !== undefined ||
    errors.description !== undefined ||
    Object.keys(errors.tagKeys).length > 0
  );
}

/** Leaves out the optional fields the user did not fill in. */
export function buildCreateEventBusInput(values: CreateEventBusValues): CreateEventBusInput {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    ...(description ? { description } : {}),
    ...(values.tags.length > 0 ? { tags: toTagMap(values.tags) } : {}),
  };
}
