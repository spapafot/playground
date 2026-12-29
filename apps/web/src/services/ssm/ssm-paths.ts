export const SSM_BASE_PATH = '/ssm';

const PARAMETERS_PATH = `${SSM_BASE_PATH}/parameters`;
const ARN_RESOURCE_SEGMENT = 5;
const ARN_RESOURCE_PREFIX = 'parameter/';
const PUBLIC_NAME_PREFIX = '/aws/';
/** Valid parameter names that a URL would read as "this folder" and "the folder above". */
const DOT_NAMES = new Set(['.', '..']);

export const LIST_TAB_SEARCH_PARAM = 'tab';
export const PUBLIC_SERVICE_SEARCH_PARAM = 'service';
export type ListTabId = 'my-parameters' | 'public-parameters' | 'settings';
export const DEFAULT_LIST_TAB: ListTabId = 'my-parameters';
export const LIST_TAB_TITLES: Record<ListTabId, string> = {
  'my-parameters': 'My parameters',
  'public-parameters': 'Public parameters',
  settings: 'Settings',
};

export type ParameterTabId = 'overview' | 'history' | 'tags';
export const DEFAULT_PARAMETER_TAB: ParameterTabId = 'overview';
export const PARAMETER_TAB_TITLES: Record<ParameterTabId, string> = {
  overview: 'Overview',
  history: 'History',
  tags: 'Tags',
};

/**
 * A name holds slashes, so it is one URL-encoded segment. A name with one level is the same
 * parameter with a leading slash, which keeps "." and ".." in the URL.
 */
export function nameSegment(name: string): string {
  return encodeURIComponent(DOT_NAMES.has(name) ? `/${name}` : name);
}

function parameterPath(name: string, page: ParameterTabId | 'edit'): string {
  return `${PARAMETERS_PATH}/${nameSegment(name)}/${page}`;
}

// A parameter can be called "create", so the pages of one parameter always have a segment more
export const ssmPaths = {
  parameters: PARAMETERS_PATH,
  createParameter: `${PARAMETERS_PATH}/create`,
  manageSettings: `${PARAMETERS_PATH}/manage-settings`,
  parameterPattern: `${PARAMETERS_PATH}/:name/:tab`,
  editParameterPattern: `${PARAMETERS_PATH}/:name/edit`,
  listTab: (tab: ListTabId) =>
    tab === DEFAULT_LIST_TAB
      ? PARAMETERS_PATH
      : `${PARAMETERS_PATH}?${LIST_TAB_SEARCH_PARAM}=${tab}`,
  publicService: (service: string) =>
    `${ssmPaths.listTab('public-parameters')}&${PUBLIC_SERVICE_SEARCH_PARAM}=${encodeURIComponent(service)}`,
  parameter: (name: string, tab: ParameterTabId = DEFAULT_PARAMETER_TAB) =>
    parameterPath(name, tab),
  editParameter: (name: string) => parameterPath(name, 'edit'),
};

export function readParameterTab(tab: string | undefined): ParameterTabId {
  return tab !== undefined && Object.hasOwn(PARAMETER_TAB_TITLES, tab)
    ? (tab as ParameterTabId)
    : DEFAULT_PARAMETER_TAB;
}

export function readListTab(searchParams: URLSearchParams): ListTabId {
  const tab = searchParams.get(LIST_TAB_SEARCH_PARAM);
  return tab === 'public-parameters' || tab === 'settings' ? tab : DEFAULT_LIST_TAB;
}

/**
 * An ARN holds the name without its leading slash. Only a name with levels has one, so the slash
 * comes back for those alone.
 */
export function parameterNameFromArn(arn: string): string {
  const resource = arn.split(':')[ARN_RESOURCE_SEGMENT] ?? '';
  if (!resource.startsWith(ARN_RESOURCE_PREFIX)) return arn;
  const name = resource.slice(ARN_RESOURCE_PREFIX.length);
  return name.includes('/') ? `/${name}` : name;
}

/** The parameters of AWS, which can only be read. */
export function isPublicParameter(name: string): boolean {
  return name.startsWith(PUBLIC_NAME_PREFIX);
}
