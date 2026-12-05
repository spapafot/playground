import type { TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { StatusCell } from '../../components/StatusCell';
import { formatRegionName, type ModelNames, resourceStatus } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import type { InferenceProfile } from '../inference-types';

type Column = TableProps.ColumnDefinition<InferenceProfile>;

function RegionsCell({ profile }: { profile: InferenceProfile }) {
  const regions = profile.models.map((model) => formatRegionName(model.region));
  if (regions.length === 0) return <>{EMPTY_VALUE}</>;
  // The console lists one Region per line, each but the last followed by a comma
  return (
    <>
      {regions.map((region, index) => (
        <div key={`${region}-${index}`}>{index < regions.length - 1 ? `${region},` : region}</div>
      ))}
    </>
  );
}

/** The model of a profile: the first Region's model, by name. */
export function profileModelName(profile: InferenceProfile, names: ModelNames): string {
  const modelId = profile.models[0]?.modelId;
  return modelId ? names.modelName(modelId) : EMPTY_VALUE;
}

/** Fixed widths: the table scrolls sideways as the console's does instead of squeezing columns. */
export function profileColumns(names: ModelNames) {
  const columns = {
    name: {
      id: 'name',
      width: 200,
      header: 'Name',
      cell: (profile) => (
        <RouterLink href={inferencePaths.profile(profile.id)}>{profile.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    model: {
      id: 'model',
      width: 170,
      header: 'Model',
      cell: (profile) => profileModelName(profile, names),
      sortingComparator: (first, second) =>
        profileModelName(first, names).localeCompare(profileModelName(second, names)),
    },
    status: {
      id: 'status',
      width: 110,
      header: 'Status',
      cell: (profile) => <StatusCell status={resourceStatus(profile.status)} />,
      sortingField: 'status',
    },
    description: {
      id: 'description',
      width: 300,
      header: 'Description',
      cell: (profile) => profile.description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
    id: {
      id: 'id',
      width: 320,
      header: 'Inference profile ID',
      cell: (profile) => <CopyableValue label="Inference profile ID" value={profile.id} />,
      sortingField: 'id',
    },
    arn: {
      id: 'arn',
      width: 420,
      header: 'Inference profile ARN',
      cell: (profile) => profile.arn,
    },
    regions: {
      id: 'regions',
      width: 260,
      header: 'AWS Regions',
      cell: (profile) => <RegionsCell profile={profile} />,
    },
    createdAt: {
      id: 'createdAt',
      width: 260,
      header: 'Creation time',
      cell: (profile) => formatDateTime(profile.createdAt),
      sortingField: 'createdAt',
    },
    updatedAt: {
      id: 'updatedAt',
      width: 260,
      header: 'Last updated',
      cell: (profile) => formatDateTime(profile.updatedAt),
      sortingField: 'updatedAt',
    },
  } satisfies Record<string, Column>;
  return columns;
}

export function matchesProfile(names: ModelNames) {
  return (profile: InferenceProfile, filteringText: string): boolean => {
    const searchText = filteringText.trim().toLowerCase();
    return [
      profile.name,
      profile.id,
      profile.description ?? '',
      profileModelName(profile, names),
    ].some((field) => field.toLowerCase().includes(searchText));
  };
}
