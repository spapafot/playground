import { isDeepStrictEqual } from 'node:util';
import type { StandardOutputConfiguration } from '@aws-sdk/client-bedrock-data-automation';
import { applyListEdit, changedSinceOpenedError } from '../../shared/loaded-state.js';
import {
  fromStandardOutputConfiguration,
  type StandardOutputSettings,
  toStandardOutputConfiguration,
} from './standard-output.js';

type Members = Record<string, unknown>;

/** A document needs at least one entry of each. */
const REQUIRED_DOCUMENT_LISTS = ['granularity', 'textFormats'] as const;
const MODALITIES = ['document', 'image', 'video', 'audio'] as const;

function isMembers(value: unknown): value is Members {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every setting is a switch or a list of independent types, grouped by modality. */
function applyEdit(current: unknown, loaded: unknown, desired: unknown): unknown {
  if (isMembers(current) && isMembers(loaded) && isMembers(desired)) {
    return Object.fromEntries(
      Object.entries(current).map(([name, value]) => [
        name,
        applyEdit(value, loaded[name], desired[name]),
      ]),
    );
  }
  if (Array.isArray(current) && Array.isArray(loaded) && Array.isArray(desired)) {
    return applyListEdit(current as string[], loaded as string[], desired as string[]);
  }
  return desired === loaded ? current : desired;
}

/**
 * What the user changed in the settings the form was opened with, applied to the current ones. The
 * save is refused when a change here and one elsewhere would together empty a list that needs an
 * entry.
 */
export function applyStandardOutputEdit(
  current: StandardOutputSettings,
  loaded: StandardOutputSettings,
  desired: StandardOutputSettings,
): StandardOutputSettings {
  const settings = applyEdit(current, loaded, desired) as StandardOutputSettings;
  const isEmptied = REQUIRED_DOCUMENT_LISTS.some(
    (name) =>
      settings.document[name].length === 0 &&
      desired.document[name].length > 0 &&
      current.document[name].length > 0,
  );
  if (isEmptied) throw changedSinceOpenedError('The document output');
  return settings;
}

/** The stored members, except for those that differ between the two states of the form. */
function replaceChanged(stored: unknown, before: unknown, after: unknown): unknown {
  if (isDeepStrictEqual(before, after)) return stored ?? after;
  if (!isMembers(before) || !isMembers(after)) return after;
  const storedMembers = isMembers(stored) ? stored : {};
  const names = new Set([...Object.keys(storedMembers), ...Object.keys(after)]);
  return Object.fromEntries(
    [...names].map((name) => [
      name,
      replaceChanged(storedMembers[name], before[name], after[name]),
    ]),
  );
}

/**
 * The stored configuration with the new settings. What does not change stays as it is stored, also
 * what the settings leave out: a modality without a configuration, and the types of a category
 * that is turned off.
 */
export function withStandardOutput(
  stored: StandardOutputConfiguration | undefined,
  settings: StandardOutputSettings,
): StandardOutputConfiguration {
  const before = toStandardOutputConfiguration(fromStandardOutputConfiguration(stored));
  const after = toStandardOutputConfiguration(settings);
  const changed = MODALITIES.filter(
    (modality) => !isDeepStrictEqual(before[modality], after[modality]),
  );
  return {
    ...stored,
    ...Object.fromEntries(
      changed.map((modality) => [
        modality,
        replaceChanged(stored?.[modality], before[modality], after[modality]),
      ]),
    ),
  };
}
