import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { PolicyKind, PolicySummary } from '../cloudfront-types';
import { DeletePolicyModal } from './DeletePolicyModal';
import { UnknownPolicyKind } from './LoadedPolicy';
import { isPolicyKind, POLICY_KINDS, policyLabel } from './policy-kinds';
import { usePolicies } from './policy-queries';

const KINDS = Object.keys(POLICY_KINDS) as PolicyKind[];

function columnsOf(kind: PolicyKind): TableProps.ColumnDefinition<PolicySummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: ({ id, name, isManaged }) => (
        <RouterLink href={cloudFrontPaths.policy(kind, id)}>
          {policyLabel(name, isManaged)}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
      minWidth: 200,
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => orEmpty(description),
      sortingField: 'description',
      minWidth: 240,
    },
  ];
}

const CUSTOM_COLUMNS: TableProps.ColumnDefinition<PolicySummary>[] = [
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
    sortingField: 'lastModifiedAt',
    minWidth: 160,
  },
  {
    id: 'distributions',
    header: 'Distributions',
    cell: ({ distributionCount }) => distributionCount,
    sortingField: 'distributionCount',
    minWidth: 130,
  },
];

function ManagedPolicies({
  kind,
  policies,
}: {
  kind: PolicyKind;
  policies: PolicySummary[] | undefined;
}) {
  const columnDefinitions = columnsOf(kind);
  const { items, collectionProps } = useCollection(policies ?? [], {
    sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
  });
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={columnDefinitions}
      trackBy="id"
      wrapLines
      loading={!policies}
      loadingText="Loading managed policies"
      header={
        <Header variant="h2" info={<InfoLink topic="Managed policies" />}>
          Managed policies
        </Header>
      }
    />
  );
}

function PoliciesOfKind({ kind }: { kind: PolicyKind }) {
  const navigate = useNavigate();
  const query = usePolicies(kind);
  // The refreshed list drops the row before the dialog closes, so the dialog has its own copy
  const [toDelete, setToDelete] = useState<PolicySummary | null>(null);
  const { label } = POLICY_KINDS[kind];
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(cloudFrontPaths.createPolicy(kind))}>
      Create {label}
    </Button>
  );
  const hasLoaded = query.data !== undefined;

  return (
    <SpaceBetween size="l">
      {(hasLoaded || !query.error) && (
        <ManagedPolicies kind={kind} policies={query.data?.filter((policy) => policy.isManaged)} />
      )}
      <ResourceTable
        variant="container"
        title="Custom policies"
        info={<InfoLink topic="Custom policies" />}
        query={{ ...query, data: query.data?.filter((policy) => !policy.isManaged) }}
        columnDefinitions={[...columnsOf(kind), ...CUSTOM_COLUMNS]}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description ?? '']}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(cloudFrontPaths.editPolicy(kind, selected.id))}
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => selected && setToDelete(selected)}>
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
        emptyTitle={`No custom ${label.replace(/policy$/, 'policies')}`}
        emptyDescription={`You don't have any custom ${label.replace(/policy$/, 'policies')}.`}
        emptyAction={createButton('normal')}
      />
      {toDelete && (
        <DeletePolicyModal
          kind={kind}
          id={toDelete.id}
          name={toDelete.name}
          onDismiss={() => setToDelete(null)}
        />
      )}
    </SpaceBetween>
  );
}

export function PoliciesPage() {
  // The side navigation leads here without a kind, so that it marks all of them
  const { policyKind = 'cache' } = useParams();
  const navigate = useNavigate();
  if (!isPolicyKind(policyKind)) return <UnknownPolicyKind />;
  return (
    <ContentLayout header={<Header variant="h1">Policies</Header>}>
      <Tabs
        activeTabId={policyKind}
        ariaLabel="Kinds of policies"
        onChange={({ detail }) =>
          navigate(cloudFrontPaths.policies(detail.activeTabId as PolicyKind))
        }
        tabs={KINDS.map((kind) => ({
          id: kind,
          label: POLICY_KINDS[kind].tab,
          content: <PoliciesOfKind kind={kind} />,
        }))}
      />
    </ContentLayout>
  );
}
