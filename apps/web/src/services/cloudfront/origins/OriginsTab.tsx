import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudFrontApi } from '../cloudfront-api';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, Origin, OriginGroup } from '../cloudfront-types';
import { PartsTable } from '../distribution/PartsTable';
import { originHeaderProblem } from '../header-values';
import { BucketAccessAlert } from './BucketAccessAlert';
import { domainKindOf } from './origin-form';

const ORIGIN_KIND_LABELS = { s3: 'S3', custom: 'Custom origin', vpc: 'VPC origin' };

function originAccess({ originAccessControlId, originAccessIdentity }: Origin) {
  if (originAccessControlId) {
    return (
      <RouterLink href={cloudFrontPaths.accessControl(originAccessControlId)}>
        {originAccessControlId}
      </RouterLink>
    );
  }
  return orEmpty(originAccessIdentity);
}

function originColumns(distributionId: string): TableProps.ColumnDefinition<Origin>[] {
  return [
    {
      id: 'name',
      header: 'Origin name',
      cell: ({ id }) => (
        <RouterLink href={cloudFrontPaths.editOrigin(distributionId, id)}>{id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
      minWidth: 180,
    },
    {
      id: 'domain',
      header: 'Origin domain',
      cell: ({ domainName }) => domainName,
      sortingField: 'domainName',
      minWidth: 180,
    },
    {
      id: 'path',
      header: 'Origin path',
      cell: ({ path }) => orEmpty(path),
      sortingField: 'path',
      minWidth: 160,
    },
    {
      id: 'type',
      header: 'Origin type',
      cell: ({ kind }) => ORIGIN_KIND_LABELS[kind],
      sortingField: 'kind',
    },
    {
      id: 'shield',
      header: 'Origin Shield region',
      cell: ({ shieldRegion }) => orEmpty(shieldRegion),
      sortingField: 'shieldRegion',
    },
    { id: 'access', header: 'Origin access', cell: originAccess },
  ];
}

function groupColumns(distributionId: string): TableProps.ColumnDefinition<OriginGroup>[] {
  return [
    {
      id: 'name',
      header: 'Origin group name',
      cell: ({ id }) => (
        <RouterLink href={cloudFrontPaths.editOriginGroup(distributionId, id)}>{id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'origins',
      header: 'Origins',
      cell: ({ originIds }) => originIds.join(', '),
      minWidth: 220,
    },
    {
      id: 'criteria',
      header: 'Failover criteria',
      cell: ({ statusCodes }) => statusCodes.join(', ') || EMPTY_VALUE,
    },
  ];
}

export function OriginsTab({ distribution }: { distribution: DistributionDetail }) {
  const { id, origins, originGroups, behaviors } = distribution;

  function usersOf(targetId: string): string[] {
    return behaviors
      .filter((behavior) => behavior.targetOriginId === targetId)
      .map(({ pathPattern }) => pathPattern ?? 'Default (*)');
  }

  function originDeleteProblem(origin: Origin): string | undefined {
    if (origins.length === 1) return 'A distribution needs at least one origin.';
    const patterns = usersOf(origin.id);
    if (patterns.length > 0) return `Behaviors use this origin: ${patterns.join(', ')}.`;
    const groups = originGroups.filter(({ originIds }) => originIds.includes(origin.id));
    return groups.length > 0
      ? `Origin groups use this origin: ${groups.map((group) => group.id).join(', ')}.`
      : undefined;
  }

  function groupDeleteProblem(group: OriginGroup): string | undefined {
    const patterns = usersOf(group.id);
    return patterns.length > 0
      ? `Behaviors use this origin group: ${patterns.join(', ')}.`
      : undefined;
  }

  return (
    <SpaceBetween size="l">
      {origins
        .filter(
          (origin) => origin.originAccessControlId && domainKindOf(origin.domainName) === 's3',
        )
        .map((origin) => (
          <BucketAccessAlert key={origin.id} distributionId={id} origin={origin} />
        ))}
      {origins.flatMap((origin) =>
        origin.customHeaders.flatMap(({ name, value }) => {
          const problem = originHeaderProblem(name, value);
          return problem
            ? [
                <Alert key={`${origin.id} ${name}`} type="warning" header={`Origin ${origin.id}`}>
                  {problem}
                </Alert>,
              ]
            : [];
        }),
      )}
      <PartsTable
        distributionId={id}
        title="Origins"
        info={<InfoLink topic="Origins" />}
        partLabel="origin"
        getParts={(current) => current.origins}
        getName={(origin) => origin.id}
        getSearchTexts={(origin) => [
          origin.id,
          origin.domainName,
          origin.path,
          ORIGIN_KIND_LABELS[origin.kind],
          origin.shieldRegion ?? '',
          origin.originAccessControlId ?? '',
        ]}
        columnDefinitions={originColumns(id)}
        createPath={cloudFrontPaths.createOrigin(id)}
        createText="Create origin"
        editPath={(origin) => cloudFrontPaths.editOrigin(id, origin.id)}
        onDelete={(origin) => cloudFrontApi.deleteOrigin(id, origin.id)}
        getDeleteProblem={originDeleteProblem}
        emptyTitle="No origins"
        emptyDescription="You don't have any origins."
      />
      <PartsTable
        distributionId={id}
        title="Origin groups"
        info={<InfoLink topic="Origin groups" />}
        partLabel="origin group"
        getParts={(current) => current.originGroups}
        getName={(group) => group.id}
        getSearchTexts={(group) => [group.id, ...group.originIds]}
        columnDefinitions={groupColumns(id)}
        createPath={cloudFrontPaths.createOriginGroup(id)}
        createText="Create origin group"
        createVariant="normal"
        editPath={(group) => cloudFrontPaths.editOriginGroup(id, group.id)}
        onDelete={(group) => cloudFrontApi.deleteOriginGroup(id, group.id)}
        getDeleteProblem={groupDeleteProblem}
        emptyTitle="No origin groups"
        emptyDescription="You don't have any origin groups."
      />
    </SpaceBetween>
  );
}
