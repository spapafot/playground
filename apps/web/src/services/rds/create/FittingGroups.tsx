import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { rdsSharedApi } from '../rds-api';
import { isAuroraEngine } from '../rds-format';
import type { EngineVersion } from '../rds-types';
import { createApi } from './create-api';
import {
  createKeys,
  useClusterParameterGroupOptions,
  useOptionGroupOptions,
  useParameterGroupOptions,
} from './create-queries';
import type { DatabaseForm } from './database-form';

type GroupNames = Pick<
  DatabaseForm,
  'parameterGroupName' | 'clusterParameterGroupName' | 'optionGroupName'
>;
interface Group {
  name: string;
  isDefault: boolean;
}

function defaultGroupName(groups: readonly Group[] | undefined): string {
  return groups?.find((group) => group.isDefault)?.name ?? '';
}

/** The group when the version offers it, otherwise the default one of the version. */
async function fittingName(name: string, listGroups: () => Promise<Group[]>): Promise<string> {
  if (name === '') return name;
  const groups = await listGroups();
  return groups.some((group) => group.name === name) ? name : defaultGroupName(groups);
}

function groupNamesOf(source: DatabaseForm): GroupNames {
  const { parameterGroupName, clusterParameterGroupName, optionGroupName } = source;
  return { parameterGroupName, clusterParameterGroupName, optionGroupName };
}

async function readFittingGroups(source: DatabaseForm): Promise<GroupNames> {
  const { engine } = source;
  const names = groupNamesOf(source);
  if (Object.values(names).every((name) => name === '')) return names;
  const versions = await rdsSharedApi.listEngineVersions(engine);
  const version = versions.find((candidate) => candidate.version === source.engineVersion);
  const family = version?.parameterGroupFamily;
  const majorVersion = version?.majorVersion;
  // Without the version nothing says which groups fit, so the form shows those of the source
  if (!family || !majorVersion) return names;
  const [parameterGroupName, clusterParameterGroupName, optionGroupName] = await Promise.all([
    fittingName(names.parameterGroupName, () => createApi.listParameterGroups(family)),
    fittingName(names.clusterParameterGroupName, () =>
      createApi.listClusterParameterGroups(family),
    ),
    // Aurora has no option groups to choose
    isAuroraEngine(engine)
      ? names.optionGroupName
      : fittingName(names.optionGroupName, () => createApi.listOptionGroups(engine, majorVersion)),
  ]);
  return { parameterGroupName, clusterParameterGroupName, optionGroupName };
}

interface FittingGroupsProps {
  /** The form of a source: a database, or a snapshot. */
  initial: DatabaseForm;
  children: (initial: DatabaseForm) => ReactNode;
}

/**
 * A source that was upgraded to another major version keeps the parameter and option groups of
 * the old one, which a new database must not get. The form opens once the groups were checked, so
 * it shows and sends the same ones.
 */
export function FittingGroups({ initial, children }: FittingGroupsProps) {
  // The form keeps what the user typed, so it stays open whatever is read later
  const [source] = useState(initial);
  const groups = useQuery<GroupNames, ApiError>({
    queryKey: createKeys.fittingGroups(
      source.engine,
      source.engineVersion,
      Object.values(groupNamesOf(source)),
    ),
    queryFn: () => readFittingGroups(source),
  });
  const names = freshData(groups);
  if (names) return children({ ...source, ...names });
  if (groups.error) {
    return (
      <ResourceErrorAlert
        error={groups.error}
        resourceLabel="parameter and option groups"
        onRetry={() => void groups.refetch()}
      />
    );
  }
  return <LoadingState text="Loading groups" />;
}

interface NewDefaultGroups {
  form: DatabaseForm;
  /** True until the default groups of the chosen version are known. */
  isLoading: boolean;
}

/**
 * The form of a Modify page with the default groups that the fields show after the choice of
 * another major version. RDS keeps the old groups unless the request names others.
 */
export function useNewDefaultGroups(
  opened: DatabaseForm,
  form: DatabaseForm,
  version: EngineVersion | undefined,
): NewDefaultGroups {
  const family = version?.parameterGroupFamily;
  const needsDefault = (field: keyof GroupNames) => opened[field] !== '' && form[field] === '';
  const parameterGroups = useParameterGroupOptions(
    needsDefault('parameterGroupName') ? family : null,
  );
  const clusterParameterGroups = useClusterParameterGroupOptions(
    needsDefault('clusterParameterGroupName') ? family : null,
  );
  const optionGroups = useOptionGroupOptions(
    form.engine,
    needsDefault('optionGroupName') ? version?.majorVersion : null,
  );
  return {
    form: {
      ...form,
      parameterGroupName: form.parameterGroupName || defaultGroupName(parameterGroups.data),
      clusterParameterGroupName:
        form.clusterParameterGroupName || defaultGroupName(clusterParameterGroups.data),
      optionGroupName: form.optionGroupName || defaultGroupName(optionGroups.data),
    },
    isLoading: [parameterGroups, clusterParameterGroups, optionGroups].some(
      (groups) => groups.isLoading,
    ),
  };
}
