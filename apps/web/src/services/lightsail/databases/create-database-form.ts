import { validateTags, type TagDraft } from '../../../utils/tags';
import { toTagInputs } from '../components/lightsail-tags';
import type { DatabaseBlueprint, DatabaseBundle } from '../lightsail-types';
import {
  DEFAULT_MASTER_DATABASE_NAME,
  DEFAULT_MASTER_USERNAME,
  masterDatabaseNameError,
  masterUsernameError,
  passwordError,
  resourceNameError,
  sortedPlans,
  type DatabaseEngine,
} from './databases-format';
import type { CreateDatabaseInput, DatabaseSnapshotSummary } from './databases-types';

/** What the create form holds; the defaults stand in for fields the user has not opened. */
export interface CreateDatabaseForm {
  name: string;
  availabilityZone: string;
  engine: DatabaseEngine;
  blueprintId: string | null;
  isCredentialsShown: boolean;
  masterUsername: string;
  masterUserPassword: string;
  confirmPassword: string;
  isDatabaseNameShown: boolean;
  masterDatabaseName: string;
  bundleId: string | null;
  tags: TagDraft[];
}

export interface CreateDatabaseErrors {
  name?: string;
  masterUsername?: string;
  masterUserPassword?: string;
  confirmPassword?: string;
  masterDatabaseName?: string;
  bundleId?: string;
  blueprintId?: string;
  tagKeys: (string | null)[];
}

/** The engine's version marked isEngineDefault, else its first version. */
export function defaultBlueprintId(
  blueprints: readonly DatabaseBlueprint[],
  engine: DatabaseEngine,
): string | null {
  const versions = blueprints.filter((blueprint) => blueprint.engine === engine);
  return (
    (versions.find((blueprint) => blueprint.isEngineDefault) ?? versions[0])?.blueprintId ?? null
  );
}

/**
 * The plan the form starts on: the snapshot's own plan when creating from one, else the
 * cheapest Standard plan.
 */
export function defaultBundleId(
  bundles: readonly DatabaseBundle[],
  snapshot: DatabaseSnapshotSummary | null,
): string | null {
  const snapshotBundle = bundles.find((bundle) => bundle.bundleId === snapshot?.fromBundleId);
  return snapshotBundle?.bundleId ?? sortedPlans(bundles, false, 'price')[0]?.bundleId ?? null;
}

/** A database from a snapshot cannot be smaller than the database the snapshot was taken of. */
export function isPlanTooSmall(
  bundle: DatabaseBundle,
  snapshot: DatabaseSnapshotSummary | null,
): boolean {
  const snapshotSize = snapshot?.sizeInGb ?? null;
  return snapshotSize !== null && bundle.diskSizeInGb < snapshotSize;
}

export function initialCreateDatabaseForm(): CreateDatabaseForm {
  return {
    name: '',
    availabilityZone: 'us-east-1a',
    engine: 'mysql',
    blueprintId: null,
    isCredentialsShown: false,
    masterUsername: DEFAULT_MASTER_USERNAME,
    masterUserPassword: '',
    confirmPassword: '',
    isDatabaseNameShown: false,
    masterDatabaseName: DEFAULT_MASTER_DATABASE_NAME,
    bundleId: null,
    tags: [],
  };
}

function hasErrors(errors: CreateDatabaseErrors): boolean {
  const { tagKeys, ...fieldErrors } = errors;
  return Object.values(fieldErrors).some(Boolean) || tagKeys.some(Boolean);
}

/** Every problem the form has; a snapshot copy skips the engine and credential fields. */
export function validateCreateDatabaseForm(
  form: CreateDatabaseForm,
  { existingNames, isFromSnapshot }: { existingNames: readonly string[]; isFromSnapshot: boolean },
): CreateDatabaseErrors | null {
  const name = form.name.trim();
  const errors: CreateDatabaseErrors = { tagKeys: validateTags(form.tags) };
  const nameError = resourceNameError(name, 'database');
  if (nameError) errors.name = nameError;
  else if (existingNames.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
    errors.name = `A database named ${name} already exists.`;
  }
  if (!form.bundleId) errors.bundleId = 'Choose a database plan.';
  if (!isFromSnapshot) {
    if (!form.blueprintId) errors.blueprintId = 'Choose a database version.';
    if (form.isCredentialsShown) {
      const usernameError = masterUsernameError(form.masterUsername.trim(), form.engine);
      if (usernameError) errors.masterUsername = usernameError;
      if (form.masterUserPassword) {
        const error = passwordError(form.masterUserPassword, form.engine);
        if (error) errors.masterUserPassword = error;
        if (form.confirmPassword !== form.masterUserPassword) {
          errors.confirmPassword = "The passwords don't match.";
        }
      }
    }
    if (form.isDatabaseNameShown) {
      const databaseNameError = masterDatabaseNameError(
        form.masterDatabaseName.trim(),
        form.engine,
      );
      if (databaseNameError) errors.masterDatabaseName = databaseNameError;
    }
  }
  return hasErrors(errors) ? errors : null;
}

/** The POST /databases body; call it only on a form that validates. */
export function toCreateDatabaseInput(
  form: CreateDatabaseForm,
  snapshotName: string | null,
): CreateDatabaseInput {
  const shared = {
    name: form.name.trim(),
    bundleId: form.bundleId ?? '',
    availabilityZone: form.availabilityZone,
    tags: toTagInputs(form.tags),
  };
  if (snapshotName !== null) return { ...shared, snapshotName };
  const password = form.isCredentialsShown ? form.masterUserPassword : '';
  return {
    ...shared,
    blueprintId: form.blueprintId ?? '',
    masterUsername: form.isCredentialsShown ? form.masterUsername.trim() : DEFAULT_MASTER_USERNAME,
    masterDatabaseName: form.isDatabaseNameShown
      ? form.masterDatabaseName.trim()
      : DEFAULT_MASTER_DATABASE_NAME,
    // An empty password lets the emulator generate one, read back on the Connect tab
    ...(password ? { masterUserPassword: password } : {}),
  };
}
