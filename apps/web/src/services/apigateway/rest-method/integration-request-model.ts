import { changedFields } from '../../../utils/changed-fields';
import type { RestIntegrationSummary, RestMethodDetail } from '../apigateway-types';
import { errorsOfEdits } from '../edit-errors';
import { definedChanges, mapChanges } from '../map-changes';
import { formatIntegrationSummary } from '../rest-api/rest-api-model';
import {
  buildIntegrationInput,
  type IntegrationFormErrors,
  type IntegrationFormValues,
  integrationValuesFrom,
  isProxyChoice,
  validateIntegration,
} from './integration-form-model';
import type {
  ContentHandling,
  IntegrationBackend,
  IntegrationRequestInput,
  PassthroughBehavior,
  UpdateIntegrationRequestInput,
} from './rest-method-types';

const INTEGRATION_REQUEST_PREFIX = 'integration.request.';
const MIN_TIMEOUT_MS = 50;
export const MAX_TIMEOUT_MS = 29000;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;
const PARAMETER_NAME_PATTERN = /^[^\s.]+$/;
const INTEGER_PATTERN = /^\d+$/;

export type MappingLocation = 'path' | 'querystring' | 'header';
export type ContentHandlingChoice = ContentHandling | 'PASSTHROUGH';

export interface MappingRow {
  name: string;
  mappedFrom: string;
}

export interface TemplateRow {
  contentType: string;
  template: string;
}

export interface IntegrationRequestValues extends IntegrationFormValues {
  timeoutMs: string;
  passthroughBehavior: PassthroughBehavior;
  contentHandling: ContentHandlingChoice;
  path: MappingRow[];
  querystring: MappingRow[];
  header: MappingRow[];
  templates: TemplateRow[];
}

export interface IntegrationRequestErrors extends IntegrationFormErrors {
  timeoutMs?: string;
  path: (string | undefined)[];
  querystring: (string | undefined)[];
  header: (string | undefined)[];
  templates: (string | undefined)[];
}

export const MAPPING_LOCATIONS: { location: MappingLocation; title: string }[] = [
  { location: 'path', title: 'URL path parameters' },
  { location: 'querystring', title: 'URL query string parameters' },
  { location: 'header', title: 'URL request headers parameters' },
];

export const PASSTHROUGH_OPTIONS: { value: PassthroughBehavior; label: string }[] = [
  {
    value: 'WHEN_NO_MATCH',
    label: 'When no template matches the request content-type header',
  },
  { value: 'WHEN_NO_TEMPLATES', label: 'When there are no templates defined (recommended)' },
  { value: 'NEVER', label: 'Never' },
];

export const CONTENT_HANDLING_OPTIONS: { value: ContentHandlingChoice; label: string }[] = [
  { value: 'PASSTHROUGH', label: 'Passthrough' },
  { value: 'CONVERT_TO_BINARY', label: 'Convert to binary' },
  { value: 'CONVERT_TO_TEXT', label: 'Convert to text' },
];

function mappingRows(parameters: Record<string, string>, location: MappingLocation): MappingRow[] {
  const prefix = `${INTEGRATION_REQUEST_PREFIX}${location}.`;
  return Object.entries(parameters)
    .filter(([parameter]) => parameter.startsWith(prefix))
    .map(([parameter, mappedFrom]) => ({ name: parameter.slice(prefix.length), mappedFrom }));
}

export function integrationRequestValuesFrom(method: RestMethodDetail): IntegrationRequestValues {
  const { integration } = method;
  const parameters = integration?.requestParameters ?? {};
  return {
    ...integrationValuesFrom(integration),
    timeoutMs: String(integration?.timeoutInMillis ?? MAX_TIMEOUT_MS),
    passthroughBehavior: (integration?.passthroughBehavior ??
      'WHEN_NO_MATCH') as PassthroughBehavior,
    contentHandling: (integration?.contentHandling ?? 'PASSTHROUGH') as ContentHandlingChoice,
    path: mappingRows(parameters, 'path'),
    querystring: mappingRows(parameters, 'querystring'),
    header: mappingRows(parameters, 'header'),
    templates: Object.entries(integration?.requestTemplates ?? {}).map(
      ([contentType, template]) => ({ contentType, template }),
    ),
  };
}

function uniqueRowErrors<Row>(
  rows: Row[],
  keyOf: (row: Row) => string,
  validate: (row: Row) => string | undefined,
): (string | undefined)[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const error = validate(row);
    if (error) return error;
    const key = keyOf(row).trim();
    if (seen.has(key)) return `${key} is already in the list.`;
    seen.add(key);
    return undefined;
  });
}

function mappingErrors(rows: MappingRow[]): (string | undefined)[] {
  return uniqueRowErrors(
    rows,
    (row) => row.name,
    (row) => {
      if (!PARAMETER_NAME_PATTERN.test(row.name.trim())) {
        return 'Enter a name without spaces or dots.';
      }
      return row.mappedFrom.trim()
        ? undefined
        : "Enter where the value comes from, such as method.request.path.id or 'text'.";
    },
  );
}

export function templateErrors(rows: TemplateRow[]): (string | undefined)[] {
  return uniqueRowErrors(
    rows,
    (row) => row.contentType,
    (row) =>
      CONTENT_TYPE_PATTERN.test(row.contentType.trim())
        ? undefined
        : 'Enter a content type such as application/json.',
  );
}

export function validateIntegrationRequest(
  values: IntegrationRequestValues,
): IntegrationRequestErrors {
  const timeout = Number(values.timeoutMs);
  const proxy = isProxyChoice(values);
  return {
    ...validateIntegration(values),
    ...(!INTEGER_PATTERN.test(values.timeoutMs.trim()) ||
    timeout < MIN_TIMEOUT_MS ||
    timeout > MAX_TIMEOUT_MS
      ? { timeoutMs: `Enter a timeout from ${MIN_TIMEOUT_MS} to ${MAX_TIMEOUT_MS} milliseconds.` }
      : {}),
    path: mappingErrors(values.path),
    querystring: mappingErrors(values.querystring),
    header: mappingErrors(values.header),
    // Proxy integrations send the request as it is, so their templates are not saved
    templates: proxy ? [] : templateErrors(values.templates),
  };
}

/**
 * The errors that stop a save. Other tools can store what the form does not allow, such as a
 * function with a stage variable, so what the user left alone needs no check. The backend is the
 * exception: it is saved as a whole, also when only one of its settings changes.
 */
export function integrationRequestErrors(
  opened: IntegrationRequestValues,
  values: IntegrationRequestValues,
): IntegrationRequestErrors {
  const errors = errorsOfEdits(validateIntegrationRequest, opened, values);
  const backend = changedFields(buildIntegrationInput(opened), buildIntegrationInput(values));
  if (Object.keys(backend).length === 0) return errors;
  return { ...validateIntegration(values), ...errors, functionValue: errors.functionValue };
}

export function hasIntegrationRequestErrors(errors: IntegrationRequestErrors): boolean {
  const { path, querystring, header, templates, ...fields } = errors;
  return (
    Object.values(fields).some(Boolean) ||
    [...path, ...querystring, ...header, ...templates].some(Boolean)
  );
}

function templatesOf({ templates }: IntegrationRequestValues): Record<string, string> {
  return Object.fromEntries(templates.map((row) => [row.contentType.trim(), row.template]));
}

export function buildIntegrationRequestInput(
  values: IntegrationRequestValues,
): IntegrationRequestInput {
  const requestParameters: Record<string, string> = {};
  for (const { location } of MAPPING_LOCATIONS) {
    for (const row of values[location]) {
      requestParameters[`${INTEGRATION_REQUEST_PREFIX}${location}.${row.name.trim()}`] =
        row.mappedFrom.trim();
    }
  }
  return {
    integration: buildIntegrationInput(values),
    timeoutInMillis: Number(values.timeoutMs),
    passthroughBehavior: values.passthroughBehavior,
    contentHandling: values.contentHandling === 'PASSTHROUGH' ? null : values.contentHandling,
    requestParameters,
    requestTemplates: isProxyChoice(values) ? {} : templatesOf(values),
  };
}

export function integrationBackendOf({
  kind,
  proxy,
  httpMethod,
  uri,
  connectionId,
  credentials,
}: RestIntegrationSummary): IntegrationBackend {
  return { kind, proxy, httpMethod, uri, connectionId, credentials };
}

/** For a save that was refused: what the method calls now, and with which role. */
export function describeBackend(integration: RestIntegrationSummary): string {
  const role = integration.credentials ? `, with the role ${integration.credentials}` : '';
  return `${formatIntegrationSummary(integration)}, ${integration.uri ?? 'without an endpoint'}${role}`;
}

/**
 * The values with the role that was set elsewhere for the same AWS service action, unless the user
 * chose another one than the `previous` integration had. The next save then keeps that role.
 */
export function withStoredRole(
  values: IntegrationRequestValues,
  previous: RestIntegrationSummary | null,
  stored: RestIntegrationSummary | null,
): IntegrationRequestValues {
  const isSameAction = stored?.kind === 'aws' && stored.uri === previous?.uri;
  const isRoleUntouched = values.roleArn === (previous?.credentials ?? '');
  return isSameAction && isRoleUntouched && stored.credentials
    ? { ...values, roleArn: stored.credentials }
    : values;
}

/**
 * What the user changed since the form was opened, or null when that is nothing. A method without
 * an integration takes everything, as the form then opens with values that are not stored.
 */
export function integrationRequestChanges(
  method: RestMethodDetail,
  values: IntegrationRequestValues,
): UpdateIntegrationRequestInput | null {
  const edited = buildIntegrationRequestInput(values);
  if (!method.integration) return edited;
  const openedValues = integrationRequestValuesFrom(method);
  const opened = buildIntegrationRequestInput(openedValues);
  const settingsOf = (input: IntegrationRequestInput) => ({
    integration: input.integration,
    timeoutInMillis: input.timeoutInMillis,
    passthroughBehavior: input.passthroughBehavior,
    contentHandling: input.contentHandling,
  });
  return definedChanges<UpdateIntegrationRequestInput>({
    ...changedFields(settingsOf(opened), settingsOf(edited)),
    requestParameters: mapChanges(opened.requestParameters, edited.requestParameters),
    // The form hides the templates of a proxy integration, so they stay as they are
    requestTemplates: isProxyChoice(values)
      ? undefined
      : mapChanges(templatesOf(openedValues), templatesOf(values)),
  });
}
