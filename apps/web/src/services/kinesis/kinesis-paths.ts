export const KINESIS_BASE_PATH = '/kinesis';

const LIST_PATH = `${KINESIS_BASE_PATH}/data-streams`;
// A stream can be called "create", so the pages of one stream have their own segment
const STREAM_PATTERN = `${LIST_PATH}/details/:streamName`;

export const STREAM_TABS = {
  consumers: 'Consumers',
  monitoring: 'Monitoring',
  configuration: 'Configuration',
  'data-viewer': 'Data viewer',
  sharing: 'Data stream sharing',
} as const;

export type StreamTabId = keyof typeof STREAM_TABS;
export const DEFAULT_STREAM_TAB: StreamTabId = 'consumers';

/** The edit pages, by the last part of their address, with their breadcrumb. */
export const EDIT_PAGES = {
  'edit-capacity-mode': 'Edit capacity mode',
  'edit-provisioned-shards': 'Edit provisioned shards',
  'edit-record-distribution-strategy': 'Edit record distribution strategy',
  'edit-maximum-record-size': 'Edit maximum record size',
  'edit-encryption': 'Edit encryption',
  'edit-data-retention-period': 'Edit data retention period',
  'edit-enhanced-metrics': 'Edit enhanced (shard-level) metrics',
  'manage-tags': 'Manage tags',
} as const;

export type EditPageId = keyof typeof EDIT_PAGES;

export function readStreamTab(tab: string | undefined): StreamTabId {
  return tab !== undefined && tab in STREAM_TABS ? (tab as StreamTabId) : DEFAULT_STREAM_TAB;
}

function streamPath(name: string): string {
  return `${LIST_PATH}/details/${encodeURIComponent(name)}`;
}

export const kinesisPaths = {
  dataStreams: LIST_PATH,
  createDataStream: `${LIST_PATH}/create`,
  streamPattern: `${STREAM_PATTERN}/:tab?`,
  editPattern: (page: EditPageId) => `${STREAM_PATTERN}/${page}`,
  sharingPolicyPattern: `${STREAM_PATTERN}/sharing-policy`,
  consumerPolicyPattern: `${STREAM_PATTERN}/consumers/:consumerId/sharing-policy`,
  stream: (name: string, tab?: StreamTabId) =>
    tab ? `${streamPath(name)}/${tab}` : streamPath(name),
  edit: (name: string, page: EditPageId) => `${streamPath(name)}/${page}`,
  sharingPolicy: (name: string, consumerId?: string) =>
    consumerId
      ? `${streamPath(name)}/consumers/${encodeURIComponent(consumerId)}/sharing-policy`
      : `${streamPath(name)}/sharing-policy`,
};
