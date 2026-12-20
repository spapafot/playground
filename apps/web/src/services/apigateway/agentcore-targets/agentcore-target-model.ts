import type { CreateAgentCoreTargetInput, ToolFilter } from './agentcore-targets-types';

const TARGET_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,100}$/;
const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_TOOL_FILTERS = 50;

export interface TargetFormValues {
  gatewayId: string | null;
  name: string;
  description: string;
  restApiId: string | null;
  stage: string | null;
  toolFilters: ToolFilter[];
}

export interface TargetFormErrors {
  gatewayId?: string;
  name?: string;
  description?: string;
  restApiId?: string;
  stage?: string;
  toolFilters?: string;
  filterRows: { path?: string; methods?: string }[];
}

export function createInitialValues(): TargetFormValues {
  return {
    gatewayId: null,
    name: '',
    description: '',
    restApiId: null,
    stage: null,
    toolFilters: [{ path: '/', methods: ['GET'] }],
  };
}

export function validateTargetForm(
  values: TargetFormValues,
  takenNames: readonly string[],
): TargetFormErrors {
  const name = values.name.trim();
  return {
    gatewayId: values.gatewayId ? undefined : 'Choose a gateway.',
    name: !name
      ? 'Enter a target name.'
      : !TARGET_NAME_PATTERN.test(name)
        ? 'Use letters and numbers, with single hyphens between them.'
        : takenNames.includes(name)
          ? `The gateway already has a target ${name}.`
          : undefined,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    restApiId: values.restApiId ? undefined : 'Choose a REST API.',
    stage: values.stage ? undefined : 'Choose a stage.',
    toolFilters: values.toolFilters.length === 0 ? 'Add at least one tool filter.' : undefined,
    filterRows: values.toolFilters.map((filter) => ({
      path: filter.path.trim().startsWith('/')
        ? undefined
        : 'Enter a path that starts with /, such as /pets or /pets/*.',
      methods: filter.methods.length > 0 ? undefined : 'Choose at least one method.',
    })),
  };
}

export function hasFormErrors(errors: TargetFormErrors): boolean {
  const { filterRows, ...fields } = errors;
  return (
    Object.values(fields).some((value) => value !== undefined) ||
    filterRows.some((row) => row.path !== undefined || row.methods !== undefined)
  );
}

export function toCreateInput(values: TargetFormValues): CreateAgentCoreTargetInput {
  return {
    gatewayId: values.gatewayId ?? '',
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    restApiId: values.restApiId ?? '',
    stage: values.stage ?? '',
    toolFilters: values.toolFilters.map((filter) => ({
      path: filter.path.trim(),
      methods: filter.methods,
    })),
  };
}
