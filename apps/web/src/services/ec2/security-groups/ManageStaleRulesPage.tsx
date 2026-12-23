import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { VpcSelect } from '../components/VpcSelect';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { DeleteStaleRulesModal } from './DeleteStaleRulesModal';
import { STALE_RULES_VPC_PARAM } from './security-group-paths';
import {
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  ruleTypeOf,
} from './security-group-rules';
import { useStaleRules } from './security-groups-queries';
import type { StaleRule } from './security-group-types';

const NO_RULES: readonly StaleRule[] = [];

function directionLabel(rule: StaleRule): string {
  return rule.direction === 'inbound' ? 'Inbound' : 'Outbound';
}

function searchTexts(rule: StaleRule): (string | null)[] {
  return [
    rule.groupId,
    rule.groupName,
    rule.ruleId,
    directionLabel(rule),
    ruleTypeOf(rule).label,
    formatProtocol(rule),
    formatPortRange(rule),
    formatRuleSource(rule),
    rule.peeringConnectionId,
    rule.description,
  ];
}

const COLUMNS: TableProps.ColumnDefinition<StaleRule>[] = [
  {
    id: 'ruleId',
    header: 'Security group rule ID',
    cell: (rule) => rule.ruleId,
    sortingField: 'ruleId',
    isRowHeader: true,
  },
  {
    id: 'groupId',
    header: 'Security group ID',
    cell: (rule) => (
      <RouterLink href={ec2Paths.securityGroup(rule.groupId)}>{rule.groupId}</RouterLink>
    ),
    sortingField: 'groupId',
  },
  {
    id: 'groupName',
    header: 'Security group name',
    cell: (rule) => rule.groupName,
    sortingField: 'groupName',
  },
  { id: 'direction', header: 'Direction', cell: directionLabel, sortingField: 'direction' },
  { id: 'type', header: 'Type', cell: (rule) => ruleTypeOf(rule).label },
  { id: 'protocol', header: 'Protocol', cell: formatProtocol },
  { id: 'portRange', header: 'Port range', cell: formatPortRange },
  // No link: the referenced group is often the one that was deleted
  { id: 'source', header: 'Source or destination', cell: formatRuleSource },
  {
    id: 'peeringConnectionId',
    header: 'Peering connection ID',
    cell: (rule) => formatValue(rule.peeringConnectionId),
  },
  { id: 'description', header: 'Description', cell: (rule) => formatValue(rule.description) },
];

/** "Manage stale rules": the rules of a VPC that reference a group which is gone. */
export function ManageStaleRulesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const vpcId = searchParams.get(STALE_RULES_VPC_PARAM);
  const staleRules = useStaleRules(vpcId);
  const [deletingRules, setDeletingRules] = useState<readonly StaleRule[]>([]);
  const rules = staleRules.data ?? NO_RULES;
  const collection = useCollection(rules, {
    filtering: {
      filteringFunction: (rule, text) =>
        searchTexts(rule).some((value) => value?.toLowerCase().includes(text.toLowerCase())),
      empty: (
        <EmptyState
          title="No stale rules"
          description={
            vpcId
              ? 'The security groups of this VPC have no stale rules.'
              : 'Choose a VPC to see the stale rules of its security groups.'
          }
        />
      ),
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
    sorting: {},
    selection: { trackBy: 'ruleId', keepSelection: true },
  });
  const selectedIds = (collection.collectionProps.selectedItems ?? []).map((rule) => rule.ruleId);
  const selectedRules = rules.filter((rule) => selectedIds.includes(rule.ruleId));

  const chooseVpc = useCallback(
    (nextVpcId: string) =>
      setSearchParams({ [STALE_RULES_VPC_PARAM]: nextVpcId }, { replace: true }),
    [setSearchParams],
  );

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Manage stale rules" />}
          description="A stale rule references a security group that was deleted, or a group in a peer VPC whose peering connection was deleted."
        >
          Manage stale rules
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container>
          <FormField label="VPC" description="The VPC whose security groups you want to check.">
            <VpcSelect selectedVpcId={vpcId} onChange={chooseVpc} selectDefault />
          </FormField>
        </Container>
        {staleRules.error && (
          <ResourceErrorAlert
            error={staleRules.error}
            resourceLabel="stale rules"
            onRetry={() => void staleRules.refetch()}
          />
        )}
        <Table
          {...collection.collectionProps}
          items={collection.items}
          selectedItems={selectedRules}
          selectionType="multi"
          trackBy="ruleId"
          loading={Boolean(vpcId) && staleRules.isPending}
          loadingText="Loading stale rules"
          columnDefinitions={COLUMNS}
          ariaLabels={{
            selectionGroupLabel: 'Stale rule selection',
            allItemsSelectionLabel: () => 'Select all stale rules',
            itemSelectionLabel: (_selection, rule) => `Select ${rule.ruleId}`,
          }}
          header={
            <Header
              counter={`(${rules.length})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh stale rules"
                    disabled={!vpcId}
                    loading={staleRules.isFetching && !staleRules.isPending}
                    onClick={() => void staleRules.refetch()}
                  />
                  <Button
                    disabled={selectedRules.length === 0}
                    onClick={() => setDeletingRules(selectedRules)}
                  >
                    Delete stale rules
                  </Button>
                </SpaceBetween>
              }
            >
              Stale rules
            </Header>
          }
          filter={
            <TextFilter
              {...collection.filterProps}
              filteringPlaceholder="Find stale rules"
              filteringAriaLabel="Find stale rules"
            />
          }
          pagination={<Pagination {...collection.paginationProps} />}
        />
      </SpaceBetween>
      {deletingRules.length > 0 && (
        <DeleteStaleRulesModal rules={deletingRules} onDismiss={() => setDeletingRules([])} />
      )}
    </ContentLayout>
  );
}
