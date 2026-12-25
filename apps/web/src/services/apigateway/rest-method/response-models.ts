import { changedFields } from '../../../utils/changed-fields';
import type { RestIntegrationResponse, RestMethodResponse } from '../apigateway-types';
import { definedChanges, mapChanges } from '../map-changes';
import {
  type ContentHandlingChoice,
  type MappingRow,
  type TemplateRow,
  templateErrors,
} from './integration-request-model';
import type { ModelRow } from './method-request-model';
import type {
  IntegrationResponseInput,
  MethodResponseInput,
  UpdateIntegrationResponseInput,
  UpdateMethodResponseInput,
} from './rest-method-types';

const STATUS_CODE_PATTERN = /^[1-5]\d\d$/;
const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;

function isValidPattern(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

function duplicateAware<Row>(
  rows: Row[],
  keyOf: (row: Row) => string,
  validate: (row: Row) => string | undefined,
): (string | undefined)[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const error = validate(row);
    if (error) return error;
    const key = keyOf(row).trim().toLowerCase();
    if (seen.has(key)) return `${keyOf(row).trim()} is already in the list.`;
    seen.add(key);
    return undefined;
  });
}

function validateStatusCode(statusCode: string, takenCodes: string[]): string | undefined {
  if (!STATUS_CODE_PATTERN.test(statusCode.trim())) {
    return 'Enter an HTTP status code from 100 to 599.';
  }
  return takenCodes.includes(statusCode.trim())
    ? `A response for status code ${statusCode.trim()} already exists.`
    : undefined;
}

export interface MethodResponseValues {
  statusCode: string;
  headers: { name: string; required: boolean }[];
  models: ModelRow[];
}

export interface MethodResponseErrors {
  statusCode?: string;
  headers: (string | undefined)[];
  models: (string | undefined)[];
}

export function methodResponseValuesFrom(
  response: RestMethodResponse | null,
): MethodResponseValues {
  if (!response) {
    return {
      statusCode: '',
      headers: [],
      models: [{ contentType: 'application/json', model: 'Empty' }],
    };
  }
  return {
    statusCode: response.statusCode,
    headers: Object.entries(response.headers).map(([name, required]) => ({ name, required })),
    models: Object.entries(response.models).map(([contentType, model]) => ({ contentType, model })),
  };
}

export function validateMethodResponse(
  values: MethodResponseValues,
  takenCodes: string[],
): MethodResponseErrors {
  return {
    statusCode: validateStatusCode(values.statusCode, takenCodes),
    headers: duplicateAware(
      values.headers,
      (row) => row.name,
      (row) => (HEADER_NAME_PATTERN.test(row.name.trim()) ? undefined : 'Enter a header name.'),
    ),
    models: duplicateAware(
      values.models,
      (row) => row.contentType,
      (row) => {
        if (!CONTENT_TYPE_PATTERN.test(row.contentType.trim())) {
          return 'Enter a content type such as application/json.';
        }
        return row.model ? undefined : 'Choose a model.';
      },
    ),
  };
}

export function hasResponseErrors(
  errors: MethodResponseErrors | IntegrationResponseErrors,
): boolean {
  return Object.values(errors).some((value: unknown) =>
    Array.isArray(value) ? value.some(Boolean) : Boolean(value),
  );
}

export function buildMethodResponseInput(values: MethodResponseValues): MethodResponseInput {
  return {
    headers: Object.fromEntries(values.headers.map((row) => [row.name.trim(), row.required])),
    models: Object.fromEntries(values.models.map((row) => [row.contentType.trim(), row.model])),
  };
}

/** What the user changed since the form was opened, or null when that is nothing. */
export function methodResponseChanges(
  opened: MethodResponseInput,
  edited: MethodResponseInput,
): UpdateMethodResponseInput | null {
  return definedChanges<UpdateMethodResponseInput>({
    headers: mapChanges(opened.headers, edited.headers),
    models: mapChanges(opened.models, edited.models),
  });
}

export interface IntegrationResponseValues {
  statusCode: string;
  selectionPattern: string;
  contentHandling: ContentHandlingChoice;
  headerMappings: MappingRow[];
  templates: TemplateRow[];
}

export interface IntegrationResponseErrors {
  statusCode?: string;
  selectionPattern?: string;
  headerMappings: (string | undefined)[];
  templates: (string | undefined)[];
}

export function integrationResponseValuesFrom(
  response: RestIntegrationResponse | null,
): IntegrationResponseValues {
  if (!response) {
    return {
      statusCode: '',
      selectionPattern: '',
      contentHandling: 'PASSTHROUGH',
      headerMappings: [],
      templates: [],
    };
  }
  return {
    statusCode: response.statusCode,
    selectionPattern: response.selectionPattern ?? '',
    contentHandling: (response.contentHandling ?? 'PASSTHROUGH') as ContentHandlingChoice,
    headerMappings: Object.entries(response.headerMappings).map(([name, mappedFrom]) => ({
      name,
      mappedFrom,
    })),
    templates: Object.entries(response.templates).map(([contentType, template]) => ({
      contentType,
      template,
    })),
  };
}

export function validateIntegrationResponse(
  values: IntegrationResponseValues,
  takenCodes: string[],
): IntegrationResponseErrors {
  return {
    statusCode: values.statusCode
      ? validateStatusCode(values.statusCode, takenCodes)
      : 'Choose a method response status code.',
    selectionPattern: isValidPattern(values.selectionPattern)
      ? undefined
      : 'Enter a valid regular expression.',
    headerMappings: duplicateAware(
      values.headerMappings,
      (row) => row.name,
      (row) => {
        if (!HEADER_NAME_PATTERN.test(row.name.trim())) return 'Enter a header name.';
        return row.mappedFrom.trim()
          ? undefined
          : "Enter a mapping value such as integration.response.header.name or 'text'.";
      },
    ),
    templates: templateErrors(values.templates),
  };
}

export function buildIntegrationResponseInput(
  values: IntegrationResponseValues,
): IntegrationResponseInput {
  return {
    selectionPattern: values.selectionPattern,
    contentHandling: values.contentHandling === 'PASSTHROUGH' ? null : values.contentHandling,
    headerMappings: Object.fromEntries(
      values.headerMappings.map((row) => [row.name.trim(), row.mappedFrom.trim()]),
    ),
    templates: Object.fromEntries(
      values.templates.map((row) => [row.contentType.trim(), row.template]),
    ),
  };
}

/** What the user changed since the form was opened, or null when that is nothing. */
export function integrationResponseChanges(
  opened: IntegrationResponseInput,
  edited: IntegrationResponseInput,
): UpdateIntegrationResponseInput | null {
  const settingsOf = ({ selectionPattern, contentHandling }: IntegrationResponseInput) => ({
    selectionPattern,
    contentHandling,
  });
  return definedChanges<UpdateIntegrationResponseInput>({
    ...changedFields(settingsOf(opened), settingsOf(edited)),
    headerMappings: mapChanges(opened.headerMappings, edited.headerMappings),
    templates: mapChanges(opened.templates, edited.templates),
  });
}

/** The console names the pattern after what it matches: a Lambda error or an HTTP status. */
export function selectionPatternLabel(integrationKind: string | undefined): string {
  if (integrationKind === 'lambda') return 'Lambda error regex';
  if (integrationKind === 'http' || integrationKind === 'vpc-link') return 'HTTP status regex';
  return 'Selection pattern';
}
