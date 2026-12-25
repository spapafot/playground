import { changedFields } from '../../../../utils/changed-fields';
import { another, named, type Rebased, rebaseForm } from '../../components/rebase-form';
import { formatJson } from '../tools-format';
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
const EMPTY_CONFIGURATION = '{\n  \n}';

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

/** An empty row to add to `rows`. */
export function newRow(rows: readonly ComponentRow[]): ComponentRow {
  const key = Math.max(-1, ...rows.map((row) => row.key)) + 1;
  return { key, id: '', configuration: EMPTY_CONFIGURATION };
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

function toComponent({ id, configuration }: ComponentRow) {
  return { id: id.trim(), configuration: parseObject(configuration) ?? {} };
}

function componentIdError(rows: readonly ComponentRow[], index: number): string | null {
  const id = rows[index]?.id.trim() ?? '';
  if (!id) return 'Enter a component identifier.';
  const firstIndex = rows.findIndex((row) => row.id.trim() === id);
  return firstIndex < index ? 'Each component identifier can be used once.' : null;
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
      id,
      configuration: formatJson(configuration),
    })),
  };
}

/** A row that differs from the stored component by its content, not only by its layout. */
function isChangedRow(opened: ConfigurationBundle, row: ComponentRow): boolean {
  const stored = opened.components.find(({ id }) => id === row.id.trim());
  if (!stored) return true;
  if (row.configuration === formatJson(stored.configuration)) return false;
  const configuration = parseObject(row.configuration);
  return (
    'configuration' in changedFields({ configuration: stored.configuration }, { configuration })
  );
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
    componentIds: errors.componentIds,
    configurations: errors.configurations.map((error, index) => (isChanged[index] ? error : null)),
  };
}

/** The user's changes on top of a version that was made elsewhere while the form was open. */
export function rebaseBundleValues(
  opened: ConfigurationBundle,
  values: BundleFormValues,
  stored: ConfigurationBundle,
): Rebased<BundleFormValues> {
  const storedValues = bundleFormValues(stored);
  const rebased = rebaseForm(
    bundleFormValues(opened),
    { ...values, commitMessage: '' },
    storedValues,
    { name: named('Name'), description: another('description') },
  );
  const removed = componentChanges(opened, values.components)?.remove ?? [];
  const changedRows = values.components.filter((row) => isChangedRow(opened, row));
  const changedIds = changedRows.map((row) => row.id.trim());
  const keptRows = storedValues.components.filter(
    ({ id }) => !removed.includes(id) && !changedIds.includes(id),
  );
  const configurationOf = (bundle: ConfigurationBundle, componentId: string) => ({
    configuration: bundle.components.find(({ id }) => id === componentId)?.configuration ?? null,
  });
  const differingIds = changedRows.filter((row) => isChangedRow(stored, row)).map(({ id }) => id);
  // Only the components that are no longer what the form was opened with
  const replacedComponents = [...differingIds.map((id) => id.trim()), ...removed]
    .filter((id) => {
      const elsewhere = changedFields(configurationOf(opened, id), configurationOf(stored, id));
      return 'configuration' in elsewhere;
    })
    .map((id) =>
      configurationOf(stored, id).configuration
        ? `another configuration of the component ${id}`
        : `no component ${id}`,
    );
  return {
    values: {
      ...rebased.values,
      commitMessage: values.commitMessage,
      components: [...keptRows, ...changedRows].map((row, key) => ({ ...row, key })),
    },
    replaced: [...rebased.replaced, ...replacedComponents],
  };
}
