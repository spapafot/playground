import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { ParameterGroupKind } from '../rds-paths';
import { rdsKeys, type RdsQueryArea, useRdsMutation } from '../rds-queries';
import { groupsApi } from './groups-api';
import type {
  CopyTarget,
  AvailableOption,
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

function parameterGroupArea(kind: ParameterGroupKind): RdsQueryArea {
  return kind === 'instance' ? 'parameter-groups' : 'cluster-parameter-groups';
}

/** Every key is under ['rds', 'subnet-groups' | 'parameter-groups' | ...]. */
export const groupsKeys = {
  subnetGroups: rdsKeys.area('subnet-groups'),
  subnetGroup: (name: string) => rdsKeys.resource('subnet-groups', name),
  parameterGroups: (kind: ParameterGroupKind) => rdsKeys.area(parameterGroupArea(kind)),
  parameterGroup: (kind: ParameterGroupKind, name: string) =>
    rdsKeys.resource(parameterGroupArea(kind), name),
  parameters: (kind: ParameterGroupKind, name: string) =>
    [...rdsKeys.resource(parameterGroupArea(kind), name), 'parameters'] as const,
  optionGroups: rdsKeys.area('option-groups'),
  optionGroup: (name: string) => rdsKeys.resource('option-groups', name),
  availableOptions: (name: string) => [
    ...rdsKeys.resource('option-groups', name),
    'available-options',
  ],
};

export function useSubnetGroups(): UseQueryResult<SubnetGroup[], ApiError> {
  return useQuery<SubnetGroup[], ApiError>({
    queryKey: groupsKeys.subnetGroups,
    queryFn: groupsApi.listSubnetGroups,
  });
}

export function useSubnetGroup(name: string): UseQueryResult<SubnetGroup, ApiError> {
  return useQuery<SubnetGroup, ApiError>({
    queryKey: groupsKeys.subnetGroup(name),
    queryFn: () => groupsApi.getSubnetGroup(name),
  });
}

export function useCreateSubnetGroup(): UseMutationResult<SubnetGroup, ApiError, SubnetGroupInput> {
  return useRdsMutation(groupsApi.createSubnetGroup, () => [groupsKeys.subnetGroups]);
}

export function useModifySubnetGroup(): UseMutationResult<
  SubnetGroup,
  ApiError,
  ModifySubnetGroupInput
> {
  return useRdsMutation(groupsApi.modifySubnetGroup, ({ name }) => [
    groupsKeys.subnetGroups,
    groupsKeys.subnetGroup(name),
  ]);
}

export function useDeleteSubnetGroup(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(
    groupsApi.deleteSubnetGroup,
    () => [groupsKeys.subnetGroups],
    (name) => [groupsKeys.subnetGroup(name)],
  );
}

export function useParameterGroups(
  kind: ParameterGroupKind,
): UseQueryResult<ParameterGroup[], ApiError> {
  return useQuery<ParameterGroup[], ApiError>({
    queryKey: groupsKeys.parameterGroups(kind),
    queryFn: () => groupsApi.listParameterGroups(kind),
  });
}

export function useParameterGroup(
  kind: ParameterGroupKind,
  name: string,
): UseQueryResult<ParameterGroup, ApiError> {
  return useQuery<ParameterGroup, ApiError>({
    queryKey: groupsKeys.parameterGroup(kind, name),
    queryFn: () => groupsApi.getParameterGroup(kind, name),
  });
}

export function useParameters(
  kind: ParameterGroupKind,
  name: string,
): UseQueryResult<Parameter[], ApiError> {
  return useQuery<Parameter[], ApiError>({
    queryKey: groupsKeys.parameters(kind, name),
    queryFn: () => groupsApi.listParameters(kind, name),
  });
}

export function useCreateParameterGroup(): UseMutationResult<
  ParameterGroup,
  ApiError,
  { kind: ParameterGroupKind; input: ParameterGroupInput }
> {
  return useRdsMutation(
    ({ kind, input }) => groupsApi.createParameterGroup(kind, input),
    ({ kind }) => [groupsKeys.parameterGroups(kind)],
  );
}

export function useCopyParameterGroup(): UseMutationResult<
  ParameterGroup,
  ApiError,
  { kind: ParameterGroupKind; sourceName: string; target: CopyTarget }
> {
  return useRdsMutation(
    ({ kind, sourceName, target }) => groupsApi.copyParameterGroup(kind, sourceName, target),
    ({ kind }) => [groupsKeys.parameterGroups(kind)],
  );
}

export function useModifyParameters(): UseMutationResult<
  void,
  ApiError,
  { kind: ParameterGroupKind; name: string; parameters: ParameterChange[] }
> {
  return useRdsMutation(
    ({ kind, name, parameters }) => groupsApi.modifyParameters(kind, name, parameters),
    ({ kind, name }) => [groupsKeys.parameters(kind, name)],
  );
}

export function useResetParameters(): UseMutationResult<
  void,
  ApiError,
  { kind: ParameterGroupKind; name: string; parameterNames: string[] }
> {
  return useRdsMutation(
    ({ kind, name, parameterNames }) => groupsApi.resetParameters(kind, name, parameterNames),
    ({ kind, name }) => [groupsKeys.parameters(kind, name)],
  );
}

export function useDeleteParameterGroup(): UseMutationResult<
  void,
  ApiError,
  { kind: ParameterGroupKind; name: string }
> {
  return useRdsMutation(
    ({ kind, name }) => groupsApi.deleteParameterGroup(kind, name),
    ({ kind }) => [groupsKeys.parameterGroups(kind)],
    ({ kind, name }) => [groupsKeys.parameterGroup(kind, name)],
  );
}

export function useOptionGroups(): UseQueryResult<OptionGroup[], ApiError> {
  return useQuery<OptionGroup[], ApiError>({
    queryKey: groupsKeys.optionGroups,
    queryFn: groupsApi.listOptionGroups,
  });
}

export function useOptionGroup(name: string): UseQueryResult<OptionGroup, ApiError> {
  return useQuery<OptionGroup, ApiError>({
    queryKey: groupsKeys.optionGroup(name),
    queryFn: () => groupsApi.getOptionGroup(name),
  });
}

export function useCreateOptionGroup(): UseMutationResult<OptionGroup, ApiError, OptionGroupInput> {
  return useRdsMutation(groupsApi.createOptionGroup, () => [groupsKeys.optionGroups]);
}

export function useCopyOptionGroup(): UseMutationResult<
  OptionGroup,
  ApiError,
  { sourceName: string; target: CopyTarget }
> {
  return useRdsMutation(
    ({ sourceName, target }) => groupsApi.copyOptionGroup(sourceName, target),
    () => [groupsKeys.optionGroups],
  );
}

/** The options that RDS has for the engine of the group. */
export function useAvailableOptions(name: string): UseQueryResult<AvailableOption[], ApiError> {
  return useQuery<AvailableOption[], ApiError>({
    queryKey: groupsKeys.availableOptions(name),
    queryFn: () => groupsApi.listAvailableOptions(name),
  });
}

export function useAddOption(): UseMutationResult<
  OptionGroup,
  ApiError,
  { name: string; option: OptionAddition }
> {
  return useRdsMutation(
    ({ name, option }) => groupsApi.addOption(name, option),
    ({ name }) => [groupsKeys.optionGroups, groupsKeys.optionGroup(name)],
  );
}

export function useModifyOption(): UseMutationResult<
  OptionGroup,
  ApiError,
  { name: string; optionName: string; change: OptionChange }
> {
  return useRdsMutation(
    ({ name, optionName, change }) => groupsApi.modifyOption(name, optionName, change),
    ({ name }) => [groupsKeys.optionGroups, groupsKeys.optionGroup(name)],
  );
}

export function useRemoveOptions(): UseMutationResult<
  OptionGroup,
  ApiError,
  { name: string; optionNames: string[]; applyImmediately: boolean }
> {
  return useRdsMutation(
    ({ name, optionNames, applyImmediately }) =>
      groupsApi.removeOptions(name, optionNames, applyImmediately),
    ({ name }) => [groupsKeys.optionGroups, groupsKeys.optionGroup(name)],
  );
}

export function useDeleteOptionGroup(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(
    groupsApi.deleteOptionGroup,
    () => [groupsKeys.optionGroups],
    (name) => [groupsKeys.optionGroup(name)],
  );
}
