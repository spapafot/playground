import {
  DEFAULT_ROUTE_PATH,
  DEFAULT_STAGE_NAME,
  functionNameFromArn,
  toFunctionArn,
  validateFunction,
  validateHttpStageName,
  validateHttpUrl,
  validateRoutePath,
} from '../apigateway-format';
import type { CreateHttpApiInput, IpAddressType } from '../apigateway-types';

export const STEP_INDEX = { configure: 0, routes: 1, stages: 2, review: 3 } as const;
export const STEP_TITLES = [
  'Configure API',
  'Configure routes',
  'Define stages',
  'Review and create',
];
const PROPOSED_ROUTE_METHOD = 'ANY';
const DEFAULT_HTTP_METHOD = 'ANY';
const MAX_API_NAME_LENGTH = 128;

export type IntegrationType = 'lambda' | 'http';

export interface IntegrationDraft {
  /** Stable key, also how routes refer to the integration before it exists. */
  key: string;
  type: IntegrationType;
  /** Function name or ARN as typed or picked. */
  functionArn: string;
  method: string;
  url: string;
}

export interface RouteDraft {
  key: string;
  method: string;
  path: string;
  integrationKey: string | null;
}

export interface StageDraft {
  key: string;
  name: string;
  autoDeploy: boolean;
}

export interface HttpApiWizardValues {
  name: string;
  ipAddressType: IpAddressType;
  integrations: IntegrationDraft[];
  routes: RouteDraft[];
  stages: StageDraft[];
  /** Routes are proposed once, when the user first leaves the first step. */
  routesProposed: boolean;
}

export interface ConfigureErrors {
  name?: string;
  integrations: { function?: string; url?: string }[];
}

export interface RouteErrors {
  path?: string;
}

export interface StageErrors {
  name?: string;
}

let nextKey = 0;

export function createKey(prefix: string): string {
  nextKey += 1;
  return `${prefix}-${nextKey}`;
}

export function createEmptyIntegration(): IntegrationDraft {
  return {
    key: createKey('integration'),
    type: 'lambda',
    functionArn: '',
    method: DEFAULT_HTTP_METHOD,
    url: '',
  };
}

export function createEmptyRoute(integrationKey: string | null = null): RouteDraft {
  return { key: createKey('route'), method: 'GET', path: '', integrationKey };
}

export function createEmptyStage(): StageDraft {
  return { key: createKey('stage'), name: '', autoDeploy: false };
}

export function createInitialValues(): HttpApiWizardValues {
  return {
    name: '',
    ipAddressType: 'ipv4',
    integrations: [],
    routes: [],
    // Every HTTP API the console creates gets an auto-deployed $default stage
    stages: [{ key: createKey('stage'), name: DEFAULT_STAGE_NAME, autoDeploy: true }],
    routesProposed: false,
  };
}

/** The function name of a Lambda integration, or the URL of an HTTP one. */
export function integrationLabel(integration: IntegrationDraft): string {
  if (integration.type === 'http') return integration.url.trim();
  return functionNameFromArn(toFunctionArn(integration.functionArn));
}

export function integrationSummary(integration: IntegrationDraft): string {
  return `${integrationLabel(integration)} (${integration.type === 'lambda' ? 'Lambda' : 'HTTP'})`;
}

/** One route per integration, as the console proposes: ANY /<function name>. */
export function proposeRoutes(integrations: IntegrationDraft[]): RouteDraft[] {
  return integrations.map((integration) => ({
    key: createKey('route'),
    method: PROPOSED_ROUTE_METHOD,
    path: integration.type === 'lambda' ? `/${integrationLabel(integration)}` : '/',
    integrationKey: integration.key,
  }));
}

export function validateConfigure(values: HttpApiWizardValues): ConfigureErrors {
  const name = values.name.trim();
  return {
    name: !name
      ? 'Enter an API name.'
      : name.length > MAX_API_NAME_LENGTH
        ? `The API name can have up to ${MAX_API_NAME_LENGTH} characters.`
        : undefined,
    integrations: values.integrations.map((integration) =>
      integration.type === 'lambda'
        ? { function: validateFunction(integration.functionArn) }
        : { url: validateHttpUrl(integration.url) },
    ),
  };
}

function routeKeyOf(route: RouteDraft): string {
  const path = route.path.trim();
  return path === DEFAULT_ROUTE_PATH ? path : `${route.method} ${path}`;
}

export function validateRoutes(values: HttpApiWizardValues): RouteErrors[] {
  const keys = values.routes.map(routeKeyOf);
  return values.routes.map((route, index) => {
    const pathError = validateRoutePath(route.path);
    if (pathError) return { path: pathError };
    if (keys.indexOf(keys[index] ?? '') !== index) {
      return { path: `The route ${keys[index]} is already defined.` };
    }
    return {};
  });
}

export function validateStages(values: HttpApiWizardValues): StageErrors[] {
  const names = values.stages.map((stage) => stage.name.trim());
  return values.stages.map((stage, index) => {
    const nameError = validateHttpStageName(stage.name);
    if (nameError) return { name: nameError };
    if (names.indexOf(names[index] ?? '') !== index) {
      return { name: `The stage ${names[index]} is already defined.` };
    }
    return {};
  });
}

function hasErrors(errors: object[]): boolean {
  return errors.some((error) => Object.values(error).some((value) => value !== undefined));
}

export function isStepValid(stepIndex: number, values: HttpApiWizardValues): boolean {
  if (stepIndex === STEP_INDEX.configure) {
    const errors = validateConfigure(values);
    return errors.name === undefined && !hasErrors(errors.integrations);
  }
  if (stepIndex === STEP_INDEX.routes) return !hasErrors(validateRoutes(values));
  if (stepIndex === STEP_INDEX.stages) return !hasErrors(validateStages(values));
  return true;
}

export function toCreateInput(values: HttpApiWizardValues): CreateHttpApiInput {
  const integrationKeys = new Set(values.integrations.map((integration) => integration.key));
  return {
    name: values.name.trim(),
    ipAddressType: values.ipAddressType,
    integrations: values.integrations.map((integration) =>
      integration.type === 'lambda'
        ? {
            key: integration.key,
            type: 'lambda',
            functionArn: toFunctionArn(integration.functionArn),
            grantPermission: true,
          }
        : {
            key: integration.key,
            type: 'http',
            method: integration.method,
            url: integration.url.trim(),
          },
    ),
    routes: values.routes.map((route) => ({
      method: route.method,
      path: route.path.trim(),
      // A route whose integration was removed in step 1 keeps no target
      integrationKey:
        route.integrationKey && integrationKeys.has(route.integrationKey)
          ? route.integrationKey
          : null,
    })),
    stages: values.stages.map((stage) => ({
      name: stage.name.trim(),
      autoDeploy: stage.autoDeploy,
    })),
  };
}
