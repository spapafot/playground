export const STEP_FUNCTIONS_BASE_PATH = '/stepfunctions';

const STATE_MACHINES_PATH = `${STEP_FUNCTIONS_BASE_PATH}/state-machines`;
const STATE_MACHINE_PATTERN = `${STATE_MACHINES_PATH}/:stateMachineName`;
// Not under the state machines: one of them can be called "create"
const CREATE_PATH = `${STEP_FUNCTIONS_BASE_PATH}/create-state-machine`;

export const STATE_MACHINE_TABS = {
  executions: 'executions',
  monitoring: 'monitoring',
  logging: 'logging',
  definition: 'definition',
  aliases: 'aliases',
  versions: 'versions',
  tags: 'tags',
} as const;

export type StateMachineTab = (typeof STATE_MACHINE_TABS)[keyof typeof STATE_MACHINE_TABS];

/** The query parameter of the create page with the state machine that it copies. */
export const COPY_FROM_PARAM = 'copyFrom';

function stateMachinePath(name: string, ...rest: string[]): string {
  return [STATE_MACHINES_PATH, ...[name, ...rest].map(encodeURIComponent)].join('/');
}

export const stepFunctionsPaths = {
  stateMachines: STATE_MACHINES_PATH,
  createStateMachine: CREATE_PATH,
  copyStateMachine: (name: string) =>
    `${CREATE_PATH}?${new URLSearchParams({ [COPY_FROM_PARAM]: name }).toString()}`,
  stateMachinePattern: STATE_MACHINE_PATTERN,
  stateMachine: (name: string, tab?: StateMachineTab) =>
    `${stateMachinePath(name)}${tab ? `?tab=${tab}` : ''}`,
  editStateMachinePattern: `${STATE_MACHINE_PATTERN}/edit`,
  editStateMachine: (name: string) => stateMachinePath(name, 'edit'),
  executionPattern: `${STATE_MACHINE_PATTERN}/executions/:executionName`,
  execution: (name: string, executionName: string) =>
    stateMachinePath(name, 'executions', executionName),
  versionPattern: `${STATE_MACHINE_PATTERN}/versions/:version`,
  version: (name: string, version: string) => stateMachinePath(name, 'versions', version),
  createAliasPattern: `${STATE_MACHINE_PATTERN}/create-alias`,
  createAlias: (name: string) => stateMachinePath(name, 'create-alias'),
  aliasPattern: `${STATE_MACHINE_PATTERN}/aliases/:aliasName`,
  alias: (name: string, aliasName: string) => stateMachinePath(name, 'aliases', aliasName),
  editAliasPattern: `${STATE_MACHINE_PATTERN}/aliases/:aliasName/edit`,
  editAlias: (name: string, aliasName: string) =>
    stateMachinePath(name, 'aliases', aliasName, 'edit'),
};
