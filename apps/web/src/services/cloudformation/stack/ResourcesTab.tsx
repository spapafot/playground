import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useStackResources } from '../cloudformation-queries';
import type { StackDetail, StackResource } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { StackStatus } from '../components/StackStatus';
import { stackResourceHref } from '../resource-links';

function PhysicalId({ resource }: { resource: StackResource }) {
  if (!resource.physicalId) return EMPTY_VALUE;
  const href = stackResourceHref(resource);
  return href ? (
    <RouterLink href={href}>{resource.physicalId}</RouterLink>
  ) : (
    <>{resource.physicalId}</>
  );
}

export function ResourcesTab({ stack }: { stack: StackDetail }) {
  return (
    <ListTable
      title="Resources"
      label="resources"
      source={useStackResources(stack)}
      columns={[
        {
          id: 'logicalId',
          header: 'Logical ID',
          cell: ({ logicalId }) => logicalId,
          sortingField: 'logicalId',
          isRowHeader: true,
          width: 220,
        },
        {
          id: 'physicalId',
          header: 'Physical ID',
          cell: (resource) => <PhysicalId resource={resource} />,
          sortingField: 'physicalId',
          width: 330,
        },
        {
          id: 'type',
          header: 'Type',
          cell: ({ type }) => type,
          sortingField: 'type',
          width: 230,
        },
        {
          id: 'status',
          header: 'Status',
          cell: ({ status }) => <StackStatus status={status} />,
          sortingField: 'status',
          width: 220,
        },
      ]}
      getKey={({ logicalId }) => logicalId}
      getSearchTexts={({ logicalId, physicalId, type, status }) => [
        logicalId,
        physicalId,
        type,
        status,
      ]}
      searchPlaceholder="Search resources"
      emptyTitle="No resources"
      emptyDescription="No resources to display"
    />
  );
}
