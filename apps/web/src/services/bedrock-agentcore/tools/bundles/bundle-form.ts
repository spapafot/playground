import type { CreateConfigurationBundleInput } from '../tools-types';

export const BUNDLE_NAME_CONSTRAINT =
  'Start with a letter. Use up to 100 letters, numbers and underscores (_).';

const BUNDLE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,99}$/;
const MAX_TEXT_LENGTH = 1000;
export const MAX_COMPONENTS = 10;
export const EMPTY_CONFIGURATION = '{\n  \n}';

export interface ComponentRow {
  /** Stable React key; rows can be removed from the middle. */
  key: number;
  id: string;
  configuration: string;
}

export interface BundleFormValues {
  name: string;
  description: string;
  commitMessage: string;
  components: ComponentRow[];
}

export interface BundleFormErrors {
  name: string | null;
  description: string | null;
  commitMessage: string | null;
  componentIds: (string | null)[];
  configurations: (string | null)[];
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function componentIdError(rows: readonly ComponentRow[], index: number): string | null {
  const id = rows[index]?.id.trim() ?? '';
  if (!id) return 'Enter a component identifier.';
  const firstIndex = rows.findIndex((row) => row.id.trim() === id);
  return firstIndex < index ? 'Each component identifier can be used once.' : null;
}

function textError(text: string): string | null {
  return text.length > MAX_TEXT_LENGTH ? 'Use up to 1,000 characters.' : null;
}

export function validateBundleForm(values: BundleFormValues): BundleFormErrors {
  return {
    name: !values.name
      ? 'Enter a name.'
      : BUNDLE_NAME_PATTERN.test(values.name)
        ? null
        : BUNDLE_NAME_CONSTRAINT,
    description: textError(values.description),
    commitMessage: textError(values.commitMessage),
    componentIds: values.components.map((_row, index) =>
      componentIdError(values.components, index),
    ),
    configurations: values.components.map((row) =>
      parseObject(row.configuration) ? null : 'Enter the configuration as a JSON object.',
    ),
  };
}

export function hasBundleErrors(errors: BundleFormErrors): boolean {
  return (
    [errors.name, errors.description, errors.commitMessage].some((error) => error !== null) ||
    [...errors.componentIds, ...errors.configurations].some((error) => error !== null)
  );
}

/** The request body; call it only once the form has no errors. */
export function toCreateBundleInput(values: BundleFormValues): CreateConfigurationBundleInput {
  return {
    name: values.name,
    description: values.description || undefined,
    commitMessage: values.commitMessage || undefined,
    components: values.components.map((row) => ({
      id: row.id.trim(),
      configuration: parseObject(row.configuration) ?? {},
    })),
  };
}
