import { changedFields } from '../../../utils/changed-fields';
import type {
  AutoDeploymentMode,
  CreateEndpointInput,
  EndpointChanges,
  EndpointSettings,
  RevisionWeight,
  WebAuthType,
  WebEndpointDetail,
} from './web-functions-api';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const FULL_WEIGHT = 100;
const SMALL_RATE_LIMIT_STEP = 100;
const LARGE_RATE_LIMIT_STEP = 1000;
const MAX_RATE_LIMIT = 10_000;
const MIN_ENVIRONMENTS = 2;
const MAX_ENVIRONMENTS = 10_000;

function steps(from: number, to: number, step: number): number[] {
  return Array.from({ length: (to - from) / step + 1 }, (_value, index) => from + index * step);
}

/** The rate limits the service takes: 0, 100 to 1000 by 100, and 1000 to 10000 by 1000. */
export const RATE_LIMIT_VALUES = [
  0,
  ...steps(SMALL_RATE_LIMIT_STEP, LARGE_RATE_LIMIT_STEP, SMALL_RATE_LIMIT_STEP),
  ...steps(LARGE_RATE_LIMIT_STEP * 2, MAX_RATE_LIMIT, LARGE_RATE_LIMIT_STEP),
];

export interface WeightRow {
  revisionId: string;
  weight: string;
}

export interface EndpointDraft {
  name: string;
  description: string;
  authType: WebAuthType;
  autoDeploymentMode: AutoDeploymentMode;
  weights: WeightRow[];
  rateLimit: string;
  maxEnvironments: string;
}

export interface EndpointErrors {
  name?: string;
  weights?: string;
  maxEnvironments?: string;
}

export function newEndpointDraft(latestRevisionId: string | undefined): EndpointDraft {
  return {
    name: '',
    description: '',
    authType: 'ApplicationManaged',
    autoDeploymentMode: 'Disabled',
    weights: latestRevisionId
      ? [{ revisionId: latestRevisionId, weight: String(FULL_WEIGHT) }]
      : [],
    rateLimit: '',
    maxEnvironments: '',
  };
}

export function toEndpointDraft(endpoint: WebEndpointDetail): EndpointDraft {
  return {
    name: endpoint.name,
    description: endpoint.description ?? '',
    authType: endpoint.authType,
    autoDeploymentMode: endpoint.autoDeploymentMode,
    weights: endpoint.revisionWeights.map((item) => ({
      revisionId: item.revisionId,
      weight: String(item.weight),
    })),
    rateLimit: endpoint.rateLimit === null ? '' : String(endpoint.rateLimit),
    maxEnvironments: endpoint.maxEnvironments === null ? '' : String(endpoint.maxEnvironments),
  };
}

function validateMaxEnvironments(text: string): string | undefined {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return Number.isInteger(value) && value >= MIN_ENVIRONMENTS && value <= MAX_ENVIRONMENTS
    ? undefined
    : `Enter a whole number from ${MIN_ENVIRONMENTS} to ${MAX_ENVIRONMENTS}.`;
}

/** An empty field removes the limit. */
function toLimit(text: string): number | null {
  return text.trim() ? Number(text) : null;
}

function validateWeights(rows: WeightRow[]): string | undefined {
  // Automatic deployment needs no weights: the endpoint follows the latest revision
  if (rows.length === 0) return undefined;
  if (rows.some((row) => !row.revisionId)) return 'Choose a revision in every row.';
  if (new Set(rows.map((row) => row.revisionId)).size !== rows.length) {
    return 'Choose each revision once.';
  }
  const total = rows.reduce((sum, row) => sum + Number(row.weight), 0);
  return rows.every((row) => Number.isInteger(Number(row.weight))) && total === FULL_WEIGHT
    ? undefined
    : 'The weights must be whole numbers that add up to 100.';
}

export function validateEndpoint(draft: EndpointDraft, isNew: boolean): EndpointErrors {
  return {
    name:
      isNew && !NAME_PATTERN.test(draft.name)
        ? 'Enter up to 64 letters, numbers, hyphens and underscores.'
        : undefined,
    weights: validateWeights(draft.weights),
    maxEnvironments: validateMaxEnvironments(draft.maxEnvironments),
  };
}

export function toEndpointSettings(draft: EndpointDraft): EndpointSettings {
  return {
    description: draft.description.trim() || undefined,
    authType: draft.authType,
    autoDeploymentMode: draft.autoDeploymentMode,
    revisionWeights:
      draft.weights.length > 0
        ? draft.weights.map((row) => ({ revisionId: row.revisionId, weight: Number(row.weight) }))
        : undefined,
    rateLimit: toLimit(draft.rateLimit),
    maxEnvironments: toLimit(draft.maxEnvironments),
  };
}

/**
 * The settings that differ from the endpoint that the form was opened with. New weights go with
 * the ones that are stored, so that the API can refuse to replace others.
 */
export function toEndpointChanges(
  opened: EndpointDraft,
  draft: EndpointDraft,
  storedWeights: RevisionWeight[],
): EndpointChanges {
  // An empty description clears the stored one, so an update can't leave it out
  const toSettings = (values: EndpointDraft) => ({
    ...toEndpointSettings(values),
    description: values.description.trim(),
  });
  const { revisionWeights, ...changes } = changedFields(toSettings(opened), toSettings(draft));
  // An endpoint always serves a revision, so without rows its weights stay as they are
  return revisionWeights
    ? { ...changes, revisionWeights, loaded: { revisionWeights: storedWeights } }
    : changes;
}

export function toCreateEndpointInput(draft: EndpointDraft): CreateEndpointInput {
  const settings = toEndpointSettings(draft);
  // A new endpoint has no limit to remove, so an empty field is left out
  return {
    name: draft.name,
    ...settings,
    rateLimit: settings.rateLimit ?? undefined,
    maxEnvironments: settings.maxEnvironments ?? undefined,
  };
}
