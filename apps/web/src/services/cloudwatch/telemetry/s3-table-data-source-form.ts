import type { DataSourceSummary } from '../logs/log-group/settings/log-settings-types';
import type { AssociateDataSourceInput, S3TableIntegrationDataSource } from './telemetry-types';

// CloudWatch Logs' rules: a name in letters, numbers and underscores, a type in lower case
const DATA_SOURCE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
const DATA_SOURCE_TYPE_PATTERN = /^[a-z0-9_]+$/;
// A removed data source can be associated again while its old data is still being deleted
const DATA_SOURCE_REMOVING = 'DATA_SOURCE_DELETE_IN_PROGRESS';

export interface DataSourceFormValues {
  name: string;
  type: string;
}

export interface DataSourceFormErrors {
  name?: string;
  type?: string;
}

export function validateDataSource(
  values: DataSourceFormValues,
  associated: readonly S3TableIntegrationDataSource[],
): DataSourceFormErrors {
  const errors: DataSourceFormErrors = {};
  const name = values.name.trim();
  const type = values.type.trim();
  if (name === '') {
    errors.name = 'Enter a data source name.';
  } else if (!DATA_SOURCE_NAME_PATTERN.test(name)) {
    errors.name = 'Data source names can contain only letters, numbers and underscores.';
  }
  if (type === '') {
    errors.type = 'Enter a data source type.';
  } else if (!DATA_SOURCE_TYPE_PATTERN.test(type)) {
    errors.type = 'Data source types can contain only lowercase letters, numbers and underscores.';
  }
  const isAssociated = associated.some(
    (source) =>
      source.name === name && source.type === type && source.status !== DATA_SOURCE_REMOVING,
  );
  if (errors.name === undefined && errors.type === undefined && isAssociated) {
    errors.name = 'This data source is already associated with the integration.';
  }
  return errors;
}

export function toAssociateDataSourceInput(values: DataSourceFormValues): AssociateDataSourceInput {
  return { name: values.name.trim(), type: values.type.trim() };
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter((value) => value !== ''))].sort();
}

/** The names of the data sources the account's log groups receive logs from. */
export function dataSourceNameSuggestions(sources: readonly DataSourceSummary[]): string[] {
  return uniqueSorted(sources.map((source) => source.name));
}

/** The types of the account's data sources with this name, or of all of them without one. */
export function dataSourceTypeSuggestions(
  sources: readonly DataSourceSummary[],
  name: string,
): string[] {
  const trimmed = name.trim();
  return uniqueSorted(
    sources
      .filter((source) => trimmed === '' || source.name === trimmed)
      .map((source) => source.type),
  );
}
