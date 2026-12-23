import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useRelatedResources } from './security-groups-queries';
import type { RelatedResource, RelatedResourceType } from './security-group-types';

const USES_GROUP = 'Uses this security group';

const RESOURCE_TYPES: Record<
  RelatedResourceType,
  { label: string; relationship: string; pathOf: (id: string) => string }
> = {
  instance: { label: 'Instance', relationship: USES_GROUP, pathOf: ec2Paths.instance },
  'network-interface': {
    label: 'Network interface',
    relationship: USES_GROUP,
    pathOf: ec2Paths.networkInterface,
  },
  'load-balancer': {
    label: 'Load balancer',
    relationship: USES_GROUP,
    pathOf: (name) => ec2Paths.loadBalancer(name),
  },
  'classic-load-balancer': {
    label: 'Classic Load Balancer',
    relationship: USES_GROUP,
    pathOf: (name) => ec2Paths.loadBalancer(name, { classic: true }),
  },
  'launch-template': {
    label: 'Launch template',
    relationship: 'Launches instances with this security group',
    pathOf: ec2Paths.launchTemplate,
  },
  'security-group': {
    label: 'Security group',
    relationship: 'Has a rule that references this security group',
    pathOf: ec2Paths.securityGroup,
  },
};

const labelOf = (resource: RelatedResource) => RESOURCE_TYPES[resource.type].label;
const relationshipOf = (resource: RelatedResource) => RESOURCE_TYPES[resource.type].relationship;

const compareByType = (first: RelatedResource, second: RelatedResource) =>
  labelOf(first).localeCompare(labelOf(second));

const COLUMNS: TableProps.ColumnDefinition<RelatedResource>[] = [
  {
    id: 'type',
    header: 'Resource type',
    cell: labelOf,
    sortingComparator: compareByType,
  },
  {
    id: 'id',
    header: 'Resource ID',
    cell: (resource) => (
      <RouterLink href={RESOURCE_TYPES[resource.type].pathOf(resource.id)}>
        {resource.id}
      </RouterLink>
    ),
    sortingField: 'id',
    isRowHeader: true,
  },
  { id: 'name', header: 'Name', cell: (resource) => formatValue(resource.name) },
  { id: 'relationship', header: 'Relationship', cell: relationshipOf },
];

/** What to check before the security group is changed or deleted. */
export function RelatedResourcesTab({ groupId }: { groupId: string }) {
  const resources = useRelatedResources(groupId);
  return (
    <ResourceTable
      title="Related resources"
      variant="container"
      description="The EC2 resources that use this security group or reference it in a rule."
      query={resources}
      columnDefinitions={COLUMNS}
      getKey={(resource) => `${resource.type} ${resource.id}`}
      getName={(resource) => resource.id}
      getSearchTexts={(resource) => [
        labelOf(resource),
        resource.id,
        resource.name ?? '',
        relationshipOf(resource),
      ]}
      emptyTitle="No related resources"
      emptyDescription="No EC2 resource uses or references this security group."
    />
  );
}
