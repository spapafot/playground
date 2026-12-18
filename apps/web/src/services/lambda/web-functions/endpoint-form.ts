import type {
  AutoDeploymentMode,
  CreateEndpointInput,
  EndpointSettings,
  WebAuthType,
  WebEndpointDetail,
} from './web-functions-api';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const FULL_WEIGHT = 100;
const MAX_RATE_LIMIT = 10_000;
const MAX_ENVIRONMENTS = 1000;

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
  rateLimit?: string;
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

function validateLimit(text: string, maximum: number): string | undefined {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= maximum
    ? undefined
    : `Enter a whole number from 1 to ${maximum}.`;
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
    rateLimit: validateLimit(draft.rateLimit, MAX_RATE_LIMIT),
    maxEnvironments: validateLimit(draft.maxEnvironments, MAX_ENVIRONMENTS),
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
    rateLimit: draft.rateLimit.trim() ? Number(draft.rateLimit) : undefined,
    maxEnvironments: draft.maxEnvironments.trim() ? Number(draft.maxEnvironments) : undefined,
  };
}

export function toCreateEndpointInput(draft: EndpointDraft): CreateEndpointInput {
  return { name: draft.name, ...toEndpointSettings(draft) };
}
