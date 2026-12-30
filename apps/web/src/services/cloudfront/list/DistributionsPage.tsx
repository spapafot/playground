import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { lastModifiedLabel, orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useDistributions } from '../cloudfront-queries';
import type { Distribution } from '../cloudfront-types';
import { DistributionActions } from './DistributionActions';

const COLUMNS: TableProps.ColumnDefinition<Distribution>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) =>
      name ? <RouterLink href={cloudFrontPaths.distribution(id)}>{name}</RouterLink> : EMPTY_VALUE,
    sortingField: 'name',
    minWidth: 120,
  },
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <RouterLink href={cloudFrontPaths.distribution(id)}>{id}</RouterLink>,
    sortingField: 'id',
    isRowHeader: true,
    minWidth: 170,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ isEnabled }) => (
      <StatusIndicator type={isEnabled ? 'success' : 'stopped'}>
        {isEnabled ? 'Enabled' : 'Disabled'}
      </StatusIndicator>
    ),
    sortingField: 'isEnabled',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 140,
  },
  { id: 'type', header: 'Type', cell: () => 'Standard' },
  {
    id: 'domainName',
    header: 'Domain name (standard)',
    cell: ({ domainName }) => <CopyableValue label="Domain name" value={domainName} />,
    sortingField: 'domainName',
    minWidth: 180,
  },
  {
    id: 'aliases',
    header: 'Alternate domain names',
    cell: ({ aliases }) => orEmpty(aliases.join(', ')),
    minWidth: 160,
  },
  {
    id: 'origins',
    header: 'Origins',
    cell: ({ originDomainNames }) => orEmpty(originDomainNames.join(', ')),
    minWidth: 180,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: lastModifiedLabel,
    sortingField: 'lastModifiedAt',
    minWidth: 180,
  },
];

/** The newest change first, as the console does. */
const DEFAULT_SORTING = { columnId: 'lastModified', isDescending: true };

export function DistributionsPage() {
  const navigate = useNavigate();
  const query = useDistributions();
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(cloudFrontPaths.createDistribution)}>
      Create distribution
    </Button>
  );
  return (
    <ResourceTable
      title="Distributions"
      info={<InfoLink topic="Distributions" />}
      query={query}
      columnDefinitions={COLUMNS}
      defaultSorting={DEFAULT_SORTING}
      isSelectable
      getKey={({ id }) => id}
      getName={({ id }) => id}
      getSearchTexts={(distribution) => [
        distribution.id,
        distribution.name ?? '',
        distribution.domainName,
        distribution.description ?? '',
        ...distribution.aliases,
        ...distribution.originDomainNames,
      ]}
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <DistributionActions distribution={selected} />
          {createButton('primary')}
        </SpaceBetween>
      )}
      emptyTitle="No distributions"
      emptyDescription="There are no distributions to display."
      emptyAction={createButton('normal')}
    />
  );
}
