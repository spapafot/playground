import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { prefixListPaths, vpcPaths } from '../vpc-paths';
import { usePrefixListActions } from './prefix-list-actions';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './prefix-list-pages';
import type { PrefixListAssociation, PrefixListSummary } from './prefix-lists-api';
import { usePrefixList, usePrefixListAssociations } from './prefix-lists-queries';
import { PrefixListEntriesTable } from './PrefixListEntriesTable';
import { VersionSelect } from './VersionSelect';

const ID_LABEL = 'Prefix list ID';
const ARN_LABEL = 'Prefix list ARN';

function PrefixListDetails({ list }: { list: PrefixListSummary }) {
  return (
    <DetailsContainer
      items={[
        { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={list.prefixListId} /> },
        { label: 'Prefix list name', value: formatValue(list.name) },
        { label: 'State', value: <VpcStateIndicator state={list.state} /> },
        { label: 'State message', value: formatValue(list.stateMessage) },
        { label: 'Address family', value: formatValue(list.addressFamily) },
        { label: 'Max entries', value: list.maxEntries ?? MISSING_VALUE },
        { label: 'Version', value: list.version ?? MISSING_VALUE },
        { label: 'Owner ID', value: formatValue(list.ownerId) },
        {
          label: ARN_LABEL,
          value: list.arn ? <CopyableValue label={ARN_LABEL} value={list.arn} /> : MISSING_VALUE,
        },
      ]}
    />
  );
}

function EntriesTab({ list }: { list: PrefixListSummary }) {
  const navigate = useNavigate();
  // Undefined follows the current version, also after a change makes a new one
  const [version, setVersion] = useState<number>();
  return (
    <PrefixListEntriesTable
      prefixListId={list.prefixListId}
      version={version}
      filters={
        list.version !== null && (
          <VersionSelect
            ariaLabel="Version"
            lastVersion={list.version}
            currentVersion={list.version}
            selectedVersion={version ?? list.version}
            onChange={(selected) => setVersion(selected === list.version ? undefined : selected)}
          />
        )
      }
      actions={
        !list.isAwsManaged && (
          <Button
            onClick={() => navigate(prefixListPaths.subpage(list.prefixListId, MODIFY_SEGMENT))}
          >
            {MODIFY_TITLE}
          </Button>
        )
      }
    />
  );
}

function AssociatedResourceLink({ resourceId }: { resourceId: string }) {
  if (resourceId.startsWith('rtb-')) {
    return <RouterLink href={vpcPaths.routeTable(resourceId)}>{resourceId}</RouterLink>;
  }
  if (resourceId.startsWith('sg-')) {
    return <RouterLink href={ec2Paths.securityGroup(resourceId)}>{resourceId}</RouterLink>;
  }
  return <>{resourceId}</>;
}

const ASSOCIATION_COLUMNS: TableProps.ColumnDefinition<PrefixListAssociation>[] = [
  {
    id: 'resourceId',
    header: 'Resource ID',
    cell: ({ resourceId }) => <AssociatedResourceLink resourceId={resourceId} />,
    sortingField: 'resourceId',
    isRowHeader: true,
  },
  {
    id: 'ownerId',
    header: 'Resource owner',
    cell: (association) => formatValue(association.ownerId),
  },
];

function AssociationsTab({ prefixListId }: { prefixListId: string }) {
  return (
    <ResourceTable
      title="Associations"
      variant="container"
      description="The route tables and security groups that use the prefix list."
      query={usePrefixListAssociations(prefixListId)}
      columnDefinitions={ASSOCIATION_COLUMNS}
      getKey={(association) => association.resourceId}
      getName={(association) => association.resourceId}
      getSearchTexts={(association) => [association.resourceId]}
      emptyTitle="No associations"
      emptyDescription="No route table or security group uses this prefix list."
    />
  );
}

export function PrefixListDetailPage() {
  const { prefixListId = '' } = useParams();
  const navigate = useNavigate();
  const prefixList = usePrefixList(prefixListId);
  const actions = usePrefixListActions(() => navigate(prefixListPaths.list));
  return (
    <ResourceDetailLayout
      id={prefixListId}
      resourceType="prefix list"
      query={prefixList}
      listHref={prefixListPaths.list}
      listTitle="Managed prefix lists"
      actions={<ResourceActions resource={prefixList.data} actions={actions} />}
    >
      {(list) => (
        <SpaceBetween size="l">
          <PrefixListDetails list={list} />
          <DetailTabs
            ariaLabel="Prefix list details tabs"
            tabs={[
              { id: 'entries', label: 'Entries', content: <EntriesTab list={list} /> },
              // AWS does not tell which resources use its own lists
              ...(list.isAwsManaged
                ? []
                : [
                    {
                      id: 'associations',
                      label: 'Associations',
                      content: <AssociationsTab prefixListId={list.prefixListId} />,
                    },
                    {
                      id: 'tags',
                      label: 'Tags',
                      content: (
                        <TagsTab
                          resourceId={list.prefixListId}
                          tags={list.tags}
                          invalidates={['prefix-lists']}
                        />
                      ),
                    },
                  ]),
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
