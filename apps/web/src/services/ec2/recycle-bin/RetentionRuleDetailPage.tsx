import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import type { RetentionRule, RuleTag } from './recycle-bin-api';
import {
  appliesToLabel,
  coversEveryResource,
  formatDays,
  lockStateLabel,
  RESOURCE_TYPES,
  ruleName,
  RuleStatus,
} from './recycle-bin-format';
import { useRetentionRule } from './recycle-bin-queries';
import { RetentionRuleActions } from './RetentionRuleActions';
import { RuleTagsModal } from './RetentionRuleModals';

const DETAIL_COLUMNS = 3;

const RULE_TAG_COLUMNS: TableProps.ColumnDefinition<RuleTag>[] = [
  { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
  { id: 'value', header: 'Value', cell: (tag) => formatValue(tag.value) },
];

export function RetentionRuleNotFound({ ruleId }: { ruleId: string }) {
  return (
    <NotFoundState
      title="Retention rule not found"
      message={`The retention rule ${ruleId} does not exist.`}
      backHref={ec2Paths.retentionRules}
      backText="Go to Retention rules"
    />
  );
}

function detailItems(rule: RetentionRule): KeyValuePairsProps.Item[] {
  return [
    { label: 'Retention rule ID', value: <CopyableValue label="Rule ID" value={rule.ruleId} /> },
    { label: 'Description', value: formatValue(rule.description) },
    { label: 'Status', value: <RuleStatus rule={rule} /> },
    { label: 'Resource type', value: RESOURCE_TYPES[rule.resourceType].option },
    { label: 'Applies to', value: appliesToLabel(rule) },
    { label: 'Retention period', value: formatDays(rule.retentionDays) },
    { label: 'Lock state', value: lockStateLabel(rule) },
    { label: 'Unlock delay period', value: formatDays(rule.unlockDelayDays) },
    { label: 'Unlocked from', value: formatDetailDate(rule.unlocksAt) },
    { label: 'Retention rule ARN', value: <CopyableValue label="Rule ARN" value={rule.arn} /> },
  ];
}

function MatchedTags({ rule }: { rule: RetentionRule }) {
  const isExclusion = coversEveryResource(rule);
  const tags = isExclusion ? rule.excludeResourceTags : rule.resourceTags;
  if (tags.length === 0) return null;
  return (
    <Table
      items={tags}
      columnDefinitions={RULE_TAG_COLUMNS}
      header={
        <Header
          variant="h2"
          counter={`(${tags.length})`}
          description={
            isExclusion
              ? 'Resources with one of these tags do not go to the Recycle Bin.'
              : 'Resources with one of these tags go to the Recycle Bin.'
          }
        >
          {isExclusion ? 'Exclusion tags' : 'Resource tags to match'}
        </Header>
      }
    />
  );
}

export function RetentionRuleDetailPage() {
  const { ruleId = '' } = useParams();
  const navigate = useNavigate();
  const { data: rule, error, isPending, refetch } = useRetentionRule(ruleId);
  const [isEditingTags, setIsEditingTags] = useState(false);

  if (isNotFound(error)) return <RetentionRuleNotFound ruleId={ruleId} />;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="refresh"
              ariaLabel="Refresh retention rule"
              onClick={() => void refetch()}
            />
            <RetentionRuleActions rule={rule} onDeleted={() => navigate(ec2Paths.retentionRules)} />
          </SpaceBetween>
        }
      >
        {rule ? ruleName(rule) : ruleId}
      </Header>
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the retention rule"
          onRetry={() => void refetch()}
        />
      )}
      <Container header={<Header variant="h2">Details</Header>}>
        {isPending && <LoadingState text="Loading retention rule" />}
        {rule && <KeyValuePairs columns={DETAIL_COLUMNS} items={detailItems(rule)} />}
      </Container>
      {rule && <MatchedTags rule={rule} />}
      {rule && (
        <TagsTable
          tags={Object.fromEntries(rule.tags.map((tag) => [tag.key, tag.value]))}
          emptyDescription="There are no tags associated with this retention rule."
          actions={<Button onClick={() => setIsEditingTags(true)}>Manage tags</Button>}
        />
      )}
      {rule && isEditingTags && (
        <RuleTagsModal rule={rule} onDismiss={() => setIsEditingTags(false)} />
      )}
    </SpaceBetween>
  );
}
