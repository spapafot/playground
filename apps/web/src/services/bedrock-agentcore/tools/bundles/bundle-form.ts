import { changedFields } from '../../../../utils/changed-fields';
import { type FieldTexts, reapplyEntries, reapplyFields } from '../../../../utils/edited-form';
import { indentJson } from '../../../../utils/json';
import { comparableJson, isJsonObject, numberError } from '../../components/exact-json';
import type {
  BundleComponentChanges,
  ConfigurationBundle,
  CreateConfigurationBundleInput,
  UpdateConfigurationBundleInput,
} from '../tools-types';

export const BUNDLE_NAME_CONSTRAINT =
  'Start with a letter. Use up to 100 letters, numbers and underscores (_).';

const BUNDLE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,99}$/;
const MAX_TEXT_LENGTH = 500;
export const MAX_COMPONENTS = 10;
export const EMPTY_CONFIGURATION = '{\n  \n}';

export const CUSTOM_NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name must be between 1 and 2048 characters.';

const CUSTOM_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,2048}$/;
const COMPONENT_ARN_PATTERN = /^arn:[^:]+:bedrock-agentcore:[^:]*:[^:]*:(runtime|gateway)\/.+/;

export type ComponentType = 'runtime' | 'gateway' | 'custom';

const MISSING_ID_ERRORS: Record<ComponentType, string> = {
  runtime: 'Choose an agent or enter its ARN.',
  gateway: 'Choose a gateway or enter its ARN.',
  custom: 'Enter a name.',
};

export interface ComponentRow {
  /** Stable React key; rows can be removed from the middle. */
  key: number;
  type: ComponentType;
  /** The ARN of a runtime or a gateway, or the name of a custom component. */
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

/** The service keeps only the identifier of a component, so its type is read from it. */
function componentTypeOf(id: string): ComponentType {
  const resourceType = COMPONENT_ARN_PATTERN.exec(id)?.[1];
  return resourceType === 'runtime' || resourceType === 'gateway' ? resourceType : 'custom';
}

/** The last part of an ARN, or the name of a custom component. */
export function componentName({ id }: ComponentRow): string {
  return id.trim().split('/').at(-1) ?? '';
}

/** An empty row to add to `rows`. */
export function newRow(rows: readonly ComponentRow[]): ComponentRow {
  const key = Math.max(-1, ...rows.map((row) => row.key)) + 1;
  return { key, type: 'runtime', id: '', configuration: EMPTY_CONFIGURATION };
}

function toComponent({ id, configuration }: ComponentRow) {
  return { id: id.trim(), configuration };
}

function componentIdError(rows: readonly ComponentRow[], index: number): string | null {
  const row = rows[index];
  if (!row) return null;
  const id = row.id.trim();
  if (!id || componentTypeOf(id) !== row.type) return MISSING_ID_ERRORS[row.type];
  if (row.type === 'custom' && !CUSTOM_NAME_PATTERN.test(id)) return CUSTOM_NAME_CONSTRAINT;
  const firstIndex = rows.findIndex((other) => other.id.trim() === id);
  return firstIndex < index ? 'This component is in the bundle already.' : null;
}

function textError(text: string): string | null {
  return text.length > MAX_TEXT_LENGTH ? 'Use up to 500 characters.' : null;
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
    configurations: values.components.map(({ configuration }) =>
      isJsonObject(configuration)
        ? numberError(configuration)
        : 'Enter the configuration as a JSON object.',
    ),
  };
}

export function hasBundleErrors(errors: BundleFormErrors): boolean {
  return (
    [errors.name, errors.description, errors.commitMessage].some((error) => error !== null) ||
    [...errors.componentIds, ...errors.configurations].some((error) => error !== null)
  );
}

/** The request body without the tags; call it only once the form has no errors. */
export function toCreateBundleInput(
  values: BundleFormValues,
): Omit<CreateConfigurationBundleInput, 'tags'> {
  return {
    name: values.name,
    description: values.description || undefined,
    commitMessage: values.commitMessage || undefined,
    components: values.components.map(toComponent),
  };
}

export function bundleFormValues(bundle: ConfigurationBundle): BundleFormValues {
  return {
    name: bundle.name,
    description: bundle.description ?? '',
    commitMessage: '',
    components: bundle.components.map(({ id, configuration }, key) => ({
      key,
      type: componentTypeOf(id),
      id,
      configuration: indentJson(configuration),
    })),
  };
}

/** A row that differs from the stored component by its content, not only by its layout. */
function isChangedRow(opened: ConfigurationBundle, row: ComponentRow): boolean {
  const stored = opened.components.find(({ id }) => id === row.id.trim());
  return !stored || comparableJson(row.configuration) !== comparableJson(stored.configuration);
}

function componentChanges(
  opened: ConfigurationBundle,
  rows: readonly ComponentRow[],
): BundleComponentChanges | undefined {
  const ids = rows.map((row) => row.id.trim());
  const set = rows.filter((row) => isChangedRow(opened, row)).map(toComponent);
  const remove = opened.components.map(({ id }) => id).filter((id) => !ids.includes(id));
  return set.length + remove.length > 0 ? { set, remove } : undefined;
}

/** Null when the user changed nothing: a commit message alone makes no version. */
export function bundleChanges(
  opened: ConfigurationBundle,
  values: BundleFormValues,
): UpdateConfigurationBundleInput | null {
  const { name, description } = changedFields(
    { name: opened.name, description: opened.description ?? '' },
    { name: values.name, description: values.description },
  );
  const components = componentChanges(opened, values.components);
  if (name === undefined && description === undefined && !components) return null;
  return {
    ...(name === undefined ? {} : { name }),
    ...(description === undefined ? {} : { description }),
    ...(components ? { components } : {}),
    commitMessage: values.commitMessage,
    loaded: { versionId: opened.versionId },
  };
}

/** Checks only what the user changed: a stored setting that stays as it is goes nowhere. */
export function validateBundleChanges(
  opened: ConfigurationBundle,
  values: BundleFormValues,
): BundleFormErrors {
  const errors = validateBundleForm(values);
  const changes = bundleChanges(opened, values);
  const isChanged = values.components.map((row) => isChangedRow(opened, row));
  const storedIds = opened.components.map(({ id }) => id);
  return {
    name: changes?.name === undefined ? null : errors.name,
    description:
      changes?.description === ''
        ? 'The service cannot remove a description. Enter another one.'
        : changes?.description === undefined
          ? null
          : errors.description,
    commitMessage:
      changes && !values.commitMessage ? 'Enter a commit message.' : errors.commitMessage,
    // Another client can store an identifier that this form would refuse
    componentIds: errors.componentIds.map((error, index) =>
      storedIds.includes(values.components[index]?.id ?? '') && error === CUSTOM_NAME_CONSTRAINT
        ? null
        : error,
    ),
    configurations: errors.configurations.map((error, index) => (isChanged[index] ? error : null)),
  };
}

/** A component is one setting: after a change elsewhere the user's stays as typed. */
export function reapplyBundleEdits(
  opened: BundleFormValues,
  current: BundleFormValues,
  reopened: BundleFormValues,
): BundleFormValues {
  const components = reapplyEntries(
    opened.components,
    current.components,
    reopened.components,
    ({ id }) => id.trim(),
  );
  return {
    ...reapplyFields(opened, current, reopened),
    components: components.map((row, key) => ({ ...row, key })),
  };
}

export function describeBundle(values: BundleFormValues): FieldTexts {
  const components = values.components.map(({ id, configuration }) => [
    `Component ${id.trim()}`,
    comparableJson(configuration),
  ]);
  return {
    Name: values.name,
    Description: values.description,
    ...(Object.fromEntries(components) as FieldTexts),
  };
}
