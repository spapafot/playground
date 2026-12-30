export const FIREHOSE_BASE_PATH = '/firehose';

const LIST_PATH = `${FIREHOSE_BASE_PATH}/streams`;
const CREATE_PATH = `${LIST_PATH}/create`;
// A stream can be called "create", so the pages of one stream have their own segment
const STREAM_PATTERN = `${LIST_PATH}/details/:streamName`;

/** The query parameter of the create page that chooses a Kinesis data stream as the source. */
export const SOURCE_STREAM_PARAMETER = 'sourceStream';

export const STREAM_TABS = { monitoring: 'Monitoring', configuration: 'Configuration' } as const;
export type StreamTabId = keyof typeof STREAM_TABS;
const DEFAULT_STREAM_TAB: StreamTabId = 'monitoring';

/** The edit pages, by the last part of their address, with their breadcrumb. */
export const EDIT_PAGES = {
  'edit-transformation': 'Edit transform and convert records',
  'edit-destination': 'Edit destination settings',
  'edit-backup': 'Edit backup settings',
  'edit-encryption': 'Edit server-side encryption',
  'edit-error-logging': 'Edit error logging',
  'edit-service-access': 'Edit service access',
  'manage-tags': 'Manage tags',
} as const;
export type EditPageId = keyof typeof EDIT_PAGES;

export function readStreamTab(tab: string | undefined): StreamTabId {
  return tab !== undefined && tab in STREAM_TABS ? (tab as StreamTabId) : DEFAULT_STREAM_TAB;
}

function streamPath(name: string): string {
  return `${LIST_PATH}/details/${encodeURIComponent(name)}`;
}

export const firehosePaths = {
  streams: LIST_PATH,
  createStream: CREATE_PATH,
  createFromDataStream: (streamName: string) =>
    `${CREATE_PATH}?${SOURCE_STREAM_PARAMETER}=${encodeURIComponent(streamName)}`,
  streamPattern: `${STREAM_PATTERN}/:tab?`,
  editPattern: (page: EditPageId) => `${STREAM_PATTERN}/${page}`,
  stream: (name: string, tab?: StreamTabId) =>
    tab ? `${streamPath(name)}/${tab}` : streamPath(name),
  edit: (name: string, page: EditPageId) => `${streamPath(name)}/${page}`,
};
