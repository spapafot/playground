export const EVENTBRIDGE_BASE_PATH = '/eventbridge';
export const DEFAULT_EVENT_BUS_NAME = 'default';
/** Query parameter that carries the chosen event bus between the list and form pages. */
export const BUS_QUERY_PARAMETER = 'bus';
/** Query parameter that carries the schedule group to the Create schedule page. */
export const GROUP_QUERY_PARAMETER = 'group';
/** Query parameter that carries the source ARN to the Create pipe page. */
export const SOURCE_QUERY_PARAMETER = 'source';
/** Query parameter that carries the archive to Start new replay. */
export const ARCHIVE_QUERY_PARAMETER = 'archive';
/** The tab of the Archives page that lists the replays. */
export const REPLAYS_TAB_ID = 'replays';
/** Query parameter of the edit wizard that opens it at a given step (1-based). */
export const STEP_QUERY_PARAMETER = 'step';
/** Query parameter that carries the schema registry between the schema pages. */
export const REGISTRY_QUERY_PARAMETER = 'registry';
/** Query parameter of a schema page that selects a version. */
export const VERSION_QUERY_PARAMETER = 'version';
/** The tab of the Schemas page with the registries of the account. */
export const CUSTOM_REGISTRY_TAB_ID = 'custom';
/** Query parameter of the bus detail page that selects a tab. */
export const TAB_QUERY_PARAMETER = 'tab';

/** Query parameter that opens Create rule with the schedule type chosen. */
export const RULE_TYPE_QUERY_PARAMETER = 'type';
export const SCHEDULE_RULE_TYPE = 'schedule';

const EVENT_BUSES_PATH = `${EVENTBRIDGE_BASE_PATH}/event-buses`;
const RULES_PATH = `${EVENTBRIDGE_BASE_PATH}/rules`;
const SCHEDULES_PATH = `${EVENTBRIDGE_BASE_PATH}/schedules`;
const SCHEDULE_GROUPS_PATH = `${EVENTBRIDGE_BASE_PATH}/schedule-groups`;

const ARCHIVES_PATH = `${EVENTBRIDGE_BASE_PATH}/archives`;
const REPLAYS_PATH = `${EVENTBRIDGE_BASE_PATH}/replays`;
const PIPES_PATH = `${EVENTBRIDGE_BASE_PATH}/pipes`;
const API_DESTINATIONS_PATH = `${EVENTBRIDGE_BASE_PATH}/api-destinations`;
const CONNECTIONS_PATH = `${EVENTBRIDGE_BASE_PATH}/connections`;
const SCHEMAS_PATH = `${EVENTBRIDGE_BASE_PATH}/schemas`;

function withQuery(path: string, name: string, value: string | undefined): string {
  return value ? `${path}?${name}=${encodeURIComponent(value)}` : path;
}

function eventBusPath(eventBusName: string): string {
  return `${EVENT_BUSES_PATH}/${encodeURIComponent(eventBusName)}`;
}

function rulePath(eventBusName: string, ruleName: string): string {
  return `${RULES_PATH}/${encodeURIComponent(eventBusName)}/${encodeURIComponent(ruleName)}`;
}

function schedulePath(groupName: string, name: string): string {
  return `${SCHEDULES_PATH}/${encodeURIComponent(groupName)}/${encodeURIComponent(name)}`;
}

function pipePath(name: string): string {
  return `${PIPES_PATH}/${encodeURIComponent(name)}`;
}

function apiDestinationPath(name: string): string {
  return `${API_DESTINATIONS_PATH}/${encodeURIComponent(name)}`;
}

function connectionPath(name: string): string {
  return `${CONNECTIONS_PATH}/${encodeURIComponent(name)}`;
}

function schemaPath(registryName: string, name: string): string {
  return `${SCHEMAS_PATH}/${encodeURIComponent(registryName)}/${encodeURIComponent(name)}`;
}

/** The Schemas page, at the tab of a custom registry when one is given. */
function schemasPath(customRegistryName?: string): string {
  if (customRegistryName === undefined) return SCHEMAS_PATH;
  const query = new URLSearchParams({ [TAB_QUERY_PARAMETER]: CUSTOM_REGISTRY_TAB_ID });
  if (customRegistryName) query.set(REGISTRY_QUERY_PARAMETER, customRegistryName);
  return `${SCHEMAS_PATH}?${query.toString()}`;
}

export const eventbridgePaths = {
  dashboard: `${EVENTBRIDGE_BASE_PATH}/dashboard`,
  eventBuses: EVENT_BUSES_PATH,
  // "create" and "send-events" are not valid targets for the :bus route; register them first.
  createEventBus: `${EVENT_BUSES_PATH}/create`,
  sendEventsPattern: `${EVENT_BUSES_PATH}/send-events`,
  eventBusPattern: `${EVENT_BUSES_PATH}/:bus`,
  editEventBusPattern: `${EVENT_BUSES_PATH}/:bus/edit`,
  eventBusPolicyPattern: `${EVENT_BUSES_PATH}/:bus/permissions`,
  rules: RULES_PATH,
  createRulePattern: `${RULES_PATH}/create`,
  rulePattern: `${RULES_PATH}/:bus/:rule`,
  editRulePattern: `${RULES_PATH}/:bus/:rule/edit`,

  eventBus: (eventBusName: string, tab?: string) =>
    withQuery(eventBusPath(eventBusName), TAB_QUERY_PARAMETER, tab),
  editEventBus: (eventBusName: string) => `${eventBusPath(eventBusName)}/edit`,
  eventBusPolicy: (eventBusName: string) => `${eventBusPath(eventBusName)}/permissions`,
  sendEvents: (eventBusName?: string) =>
    withQuery(`${EVENT_BUSES_PATH}/send-events`, BUS_QUERY_PARAMETER, eventBusName),
  rulesOf: (eventBusName?: string) => withQuery(RULES_PATH, BUS_QUERY_PARAMETER, eventBusName),
  createRule: (eventBusName?: string) =>
    withQuery(`${RULES_PATH}/create`, BUS_QUERY_PARAMETER, eventBusName),
  scheduledRules: `${EVENTBRIDGE_BASE_PATH}/scheduled-rules`,
  createScheduledRule: withQuery(
    `${RULES_PATH}/create`,
    RULE_TYPE_QUERY_PARAMETER,
    SCHEDULE_RULE_TYPE,
  ),
  rule: rulePath,
  editRule: (eventBusName: string, ruleName: string, step?: number) =>
    withQuery(`${rulePath(eventBusName, ruleName)}/edit`, STEP_QUERY_PARAMETER, step?.toString()),

  archives: ARCHIVES_PATH,
  replays: withQuery(ARCHIVES_PATH, TAB_QUERY_PARAMETER, REPLAYS_TAB_ID),
  createArchivePattern: `${ARCHIVES_PATH}/create`,
  archivePattern: `${ARCHIVES_PATH}/:name`,
  editArchivePattern: `${ARCHIVES_PATH}/:name/edit`,
  startReplayPattern: `${REPLAYS_PATH}/create`,
  replayPattern: `${REPLAYS_PATH}/:name`,
  createArchive: (eventBusName?: string) =>
    withQuery(`${ARCHIVES_PATH}/create`, BUS_QUERY_PARAMETER, eventBusName),
  archive: (name: string) => `${ARCHIVES_PATH}/${encodeURIComponent(name)}`,
  editArchive: (name: string) => `${ARCHIVES_PATH}/${encodeURIComponent(name)}/edit`,
  startReplay: (archiveName?: string) =>
    withQuery(`${REPLAYS_PATH}/create`, ARCHIVE_QUERY_PARAMETER, archiveName),
  replay: (name: string) => `${REPLAYS_PATH}/${encodeURIComponent(name)}`,

  apiDestinations: API_DESTINATIONS_PATH,
  createApiDestination: `${API_DESTINATIONS_PATH}/create`,
  apiDestinationPattern: `${API_DESTINATIONS_PATH}/:name`,
  editApiDestinationPattern: `${API_DESTINATIONS_PATH}/:name/edit`,
  apiDestination: apiDestinationPath,
  editApiDestination: (name: string) => `${apiDestinationPath(name)}/edit`,
  connections: CONNECTIONS_PATH,
  createConnection: `${CONNECTIONS_PATH}/create`,
  connectionPattern: `${CONNECTIONS_PATH}/:name`,
  editConnectionPattern: `${CONNECTIONS_PATH}/:name/edit`,
  connection: connectionPath,
  editConnection: (name: string) => `${connectionPath(name)}/edit`,

  sandbox: `${EVENTBRIDGE_BASE_PATH}/sandbox`,

  schemas: schemasPath,
  createSchemaPattern: `${SCHEMAS_PATH}/create`,
  schemaPattern: `${SCHEMAS_PATH}/:registry/:schema`,
  editSchemaPattern: `${SCHEMAS_PATH}/:registry/:schema/edit`,
  createSchema: (registryName?: string) =>
    withQuery(`${SCHEMAS_PATH}/create`, REGISTRY_QUERY_PARAMETER, registryName),
  schema: (registryName: string, name: string, version?: string) =>
    withQuery(schemaPath(registryName, name), VERSION_QUERY_PARAMETER, version),
  editSchema: (registryName: string, name: string) => `${schemaPath(registryName, name)}/edit`,

  pipes: PIPES_PATH,
  createPipe: `${PIPES_PATH}/create`,
  createPipeFrom: (sourceArn: string) =>
    withQuery(`${PIPES_PATH}/create`, SOURCE_QUERY_PARAMETER, sourceArn),
  pipePattern: `${PIPES_PATH}/:name`,
  editPipePattern: `${PIPES_PATH}/:name/edit`,
  pipe: pipePath,
  editPipe: (name: string) => `${pipePath(name)}/edit`,

  schedules: SCHEDULES_PATH,
  createSchedule: `${SCHEDULES_PATH}/create`,
  schedulePattern: `${SCHEDULES_PATH}/:group/:name`,
  editSchedulePattern: `${SCHEDULES_PATH}/:group/:name/edit`,
  createScheduleIn: (groupName?: string) =>
    withQuery(`${SCHEDULES_PATH}/create`, GROUP_QUERY_PARAMETER, groupName),
  schedule: schedulePath,
  editSchedule: (groupName: string, name: string) => `${schedulePath(groupName, name)}/edit`,
  scheduleGroups: SCHEDULE_GROUPS_PATH,
  createScheduleGroup: `${SCHEDULE_GROUPS_PATH}/create`,
  scheduleGroupPattern: `${SCHEDULE_GROUPS_PATH}/:name`,
  scheduleGroup: (name: string) => `${SCHEDULE_GROUPS_PATH}/${encodeURIComponent(name)}`,
};
