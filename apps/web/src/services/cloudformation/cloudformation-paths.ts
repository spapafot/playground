export const CLOUDFORMATION_BASE_PATH = '/cloudformation';

const STACKS_PATH = `${CLOUDFORMATION_BASE_PATH}/stacks`;
const EXPORTS_PATH = `${CLOUDFORMATION_BASE_PATH}/exports`;
const ID_NAME_SEGMENT = 1;

export const TAB_SEARCH_PARAM = 'tab';
export const EXPORT_SEARCH_PARAM = 'export';
export const DETECTION_SEARCH_PARAM = 'detection';

export type StackTabId =
  'info' | 'events' | 'resources' | 'outputs' | 'parameters' | 'template' | 'change-sets';
export const DEFAULT_STACK_TAB: StackTabId = 'info';
export const STACK_TAB_TITLES: Record<StackTabId, string> = {
  info: 'Stack info',
  events: 'Events',
  resources: 'Resources',
  outputs: 'Outputs',
  parameters: 'Parameters',
  template: 'Template',
  'change-sets': 'Change sets',
};

/** The ID of a stack is an ARN with slashes, so it is one URL-encoded segment. */
function stackPath(stackId: string): string {
  return `${STACKS_PATH}/${encodeURIComponent(stackId)}`;
}

export const cloudformationPaths = {
  stacks: STACKS_PATH,
  createStack: `${STACKS_PATH}/create`,
  stackPattern: `${STACKS_PATH}/:stackId`,
  updateStackPattern: `${STACKS_PATH}/:stackId/update`,
  driftPattern: `${STACKS_PATH}/:stackId/drift`,
  createChangeSetPattern: `${STACKS_PATH}/:stackId/change-sets/create`,
  changeSetPattern: `${STACKS_PATH}/:stackId/change-sets/:changeSetId`,
  exports: EXPORTS_PATH,
  stack: (stackId: string, tab: StackTabId = DEFAULT_STACK_TAB) =>
    tab === DEFAULT_STACK_TAB
      ? stackPath(stackId)
      : `${stackPath(stackId)}?${TAB_SEARCH_PARAM}=${tab}`,
  updateStack: (stackId: string) => `${stackPath(stackId)}/update`,
  /** With the ID of a detection, the page follows it to its end. */
  drift: (stackId: string, detectionId?: string) =>
    detectionId
      ? `${stackPath(stackId)}/drift?${DETECTION_SEARCH_PARAM}=${encodeURIComponent(detectionId)}`
      : `${stackPath(stackId)}/drift`,
  createChangeSet: (stackId: string) => `${stackPath(stackId)}/change-sets/create`,
  changeSet: (stackId: string, changeSetId: string) =>
    `${stackPath(stackId)}/change-sets/${encodeURIComponent(changeSetId)}`,
  export: (name: string) => `${EXPORTS_PATH}?${EXPORT_SEARCH_PARAM}=${encodeURIComponent(name)}`,
};

export function readStackTab(searchParams: URLSearchParams): StackTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tab !== null && Object.hasOwn(STACK_TAB_TITLES, tab)
    ? (tab as StackTabId)
    : DEFAULT_STACK_TAB;
}

/** "shop" from "arn:...:stack/shop/<uuid>" or "arn:...:changeSet/shop/<uuid>". */
export function nameFromId(id: string): string {
  return id.startsWith('arn:') ? (id.split('/')[ID_NAME_SEGMENT] ?? id) : id;
}
