import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type { ParameterGroupKind } from '../rds-paths';
import type {
  AvailableOption,
  CopyTarget,
  OptionAddition,
  OptionChange,
  OptionGroup,
  OptionGroupInput,
  Parameter,
  ParameterChange,
  ParameterGroup,
  ParameterGroupInput,
  SubnetGroup,
  ModifySubnetGroupInput,
  SubnetGroupInput,
} from './groups-types';

const SUBNET_GROUPS = `${RDS_API_PATH}/subnet-groups`;
const OPTION_GROUPS = `${RDS_API_PATH}/option-groups`;

/** The API prefix of a parameter group kind: DB parameter groups or DB cluster parameter groups. */
export function parameterGroupsApiPath(kind: ParameterGroupKind): string {
  return `${RDS_API_PATH}/${kind === 'instance' ? 'parameter-groups' : 'cluster-parameter-groups'}`;
}

function parameterGroupPath(kind: ParameterGroupKind, name: string, suffix = ''): string {
  return `${parameterGroupsApiPath(kind)}/${encode(name)}${suffix}`;
}

export const groupsApi = {
  listSubnetGroups: async (): Promise<SubnetGroup[]> =>
    (await request<{ subnetGroups: SubnetGroup[] }>(SUBNET_GROUPS)).subnetGroups,

  getSubnetGroup: async (name: string): Promise<SubnetGroup> =>
    (await request<{ subnetGroup: SubnetGroup }>(`${SUBNET_GROUPS}/${encode(name)}`)).subnetGroup,

  createSubnetGroup: async (input: SubnetGroupInput): Promise<SubnetGroup> =>
    (await request<{ subnetGroup: SubnetGroup }>(SUBNET_GROUPS, { method: 'POST', body: input }))
      .subnetGroup,

  modifySubnetGroup: async ({ name, ...body }: ModifySubnetGroupInput): Promise<SubnetGroup> =>
    (
      await request<{ subnetGroup: SubnetGroup }>(`${SUBNET_GROUPS}/${encode(name)}`, {
        method: 'PATCH',
        body,
      })
    ).subnetGroup,

  deleteSubnetGroup: (name: string): Promise<void> =>
    request<void>(`${SUBNET_GROUPS}/${encode(name)}`, { method: 'DELETE' }),

  listParameterGroups: async (kind: ParameterGroupKind): Promise<ParameterGroup[]> =>
    (await request<{ parameterGroups: ParameterGroup[] }>(parameterGroupsApiPath(kind)))
      .parameterGroups,

  getParameterGroup: async (kind: ParameterGroupKind, name: string): Promise<ParameterGroup> =>
    (await request<{ parameterGroup: ParameterGroup }>(parameterGroupPath(kind, name)))
      .parameterGroup,

  listParameters: async (kind: ParameterGroupKind, name: string): Promise<Parameter[]> =>
    (await request<{ parameters: Parameter[] }>(parameterGroupPath(kind, name, '/parameters')))
      .parameters,

  createParameterGroup: async (
    kind: ParameterGroupKind,
    input: ParameterGroupInput,
  ): Promise<ParameterGroup> =>
    (
      await request<{ parameterGroup: ParameterGroup }>(parameterGroupsApiPath(kind), {
        method: 'POST',
        body: input,
      })
    ).parameterGroup,

  copyParameterGroup: async (
    kind: ParameterGroupKind,
    sourceName: string,
    target: CopyTarget,
  ): Promise<ParameterGroup> =>
    (
      await request<{ parameterGroup: ParameterGroup }>(
        parameterGroupPath(kind, sourceName, '/copy'),
        { method: 'POST', body: target },
      )
    ).parameterGroup,

  modifyParameters: (
    kind: ParameterGroupKind,
    name: string,
    parameters: ParameterChange[],
  ): Promise<void> =>
    request<void>(parameterGroupPath(kind, name, '/parameters'), {
      method: 'PATCH',
      body: { parameters },
    }),

  /** No names resets every parameter. */
  resetParameters: (
    kind: ParameterGroupKind,
    name: string,
    parameterNames: string[],
  ): Promise<void> =>
    request<void>(parameterGroupPath(kind, name, '/reset'), {
      method: 'POST',
      body: { parameterNames },
    }),

  deleteParameterGroup: (kind: ParameterGroupKind, name: string): Promise<void> =>
    request<void>(parameterGroupPath(kind, name), { method: 'DELETE' }),

  listOptionGroups: async (): Promise<OptionGroup[]> =>
    (await request<{ optionGroups: OptionGroup[] }>(OPTION_GROUPS)).optionGroups,

  getOptionGroup: async (name: string): Promise<OptionGroup> =>
    (await request<{ optionGroup: OptionGroup }>(`${OPTION_GROUPS}/${encode(name)}`)).optionGroup,

  createOptionGroup: async (input: OptionGroupInput): Promise<OptionGroup> =>
    (await request<{ optionGroup: OptionGroup }>(OPTION_GROUPS, { method: 'POST', body: input }))
      .optionGroup,

  copyOptionGroup: async (sourceName: string, target: CopyTarget): Promise<OptionGroup> =>
    (
      await request<{ optionGroup: OptionGroup }>(`${OPTION_GROUPS}/${encode(sourceName)}/copy`, {
        method: 'POST',
        body: target,
      })
    ).optionGroup,

  listAvailableOptions: async (name: string): Promise<AvailableOption[]> =>
    (
      await request<{ availableOptions: AvailableOption[] }>(
        `${OPTION_GROUPS}/${encode(name)}/available-options`,
      )
    ).availableOptions,

  addOption: async (name: string, option: OptionAddition): Promise<OptionGroup> =>
    (
      await request<{ optionGroup: OptionGroup }>(`${OPTION_GROUPS}/${encode(name)}/options`, {
        method: 'POST',
        body: option,
      })
    ).optionGroup,

  modifyOption: async (
    name: string,
    optionName: string,
    change: OptionChange,
  ): Promise<OptionGroup> =>
    (
      await request<{ optionGroup: OptionGroup }>(
        `${OPTION_GROUPS}/${encode(name)}/options/${encode(optionName)}`,
        { method: 'PATCH', body: change },
      )
    ).optionGroup,

  removeOptions: async (
    name: string,
    optionNames: string[],
    applyImmediately: boolean,
  ): Promise<OptionGroup> =>
    (
      await request<{ optionGroup: OptionGroup }>(
        `${OPTION_GROUPS}/${encode(name)}/remove-options`,
        { method: 'POST', body: { optionNames, applyImmediately } },
      )
    ).optionGroup,

  deleteOptionGroup: (name: string): Promise<void> =>
    request<void>(`${OPTION_GROUPS}/${encode(name)}`, { method: 'DELETE' }),
};
