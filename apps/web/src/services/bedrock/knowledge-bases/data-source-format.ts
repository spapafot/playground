import { MANAGED_CONNECTOR_TYPE } from './knowledge-bases-format';
import type { DataSource } from './knowledge-bases-types';
import { formatChunking } from './vector/chunking-form';
import { formatParser } from './vector/data-source-form';

/** A managed connector chunks on its own, which is the default too. */
export function formatDataSourceChunking({ chunking }: Pick<DataSource, 'chunking'>): string {
  return chunking ? formatChunking(chunking) : 'Default';
}

export function formatDataSourceParser({
  type,
  parsing,
}: Pick<DataSource, 'type' | 'parsing'>): string {
  return type === MANAGED_CONNECTOR_TYPE ? 'Managed parser' : formatParser(parsing?.strategy);
}
