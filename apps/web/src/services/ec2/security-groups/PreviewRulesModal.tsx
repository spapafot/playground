import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { formatValue } from '../ec2-format';
import {
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  ruleTypeOf,
} from './security-group-rules';
import type { RuleChanges, RuleDirection, SecurityGroupRule } from './security-group-types';

type ChangeKind = 'Added' | 'Modified' | 'Deleted';

interface ChangeRow {
  key: string;
  kind: ChangeKind;
  rule: SecurityGroupRule;
  /** The rule as it is now, for a modified one. */
  before?: SecurityGroupRule;
}

const CHANGE_INDICATORS: Record<
  ChangeKind,
  Required<Pick<StatusIndicatorProps, 'type' | 'colorOverride'>>
> = {
  Added: { type: 'success', colorOverride: 'green' },
  Modified: { type: 'info', colorOverride: 'blue' },
  Deleted: { type: 'stopped', colorOverride: 'red' },
};

function toChangeRows(changes: RuleChanges): ChangeRow[] {
  return [
    ...changes.added.map((rule, index) => ({
      key: `added-${index}`,
      kind: 'Added' as const,
      rule,
    })),
    ...changes.modified.map(({ before, after }) => ({
      key: after.ruleId,
      kind: 'Modified' as const,
      rule: after,
      before,
    })),
    ...changes.deleted.map((rule) => ({ key: rule.ruleId, kind: 'Deleted' as const, rule })),
  ];
}

/** The value after the change, and below it the current one when the change replaces it. */
function changedCell(row: ChangeRow, format: (rule: SecurityGroupRule) => string) {
  const value = format(row.rule);
  const previous = row.before ? format(row.before) : value;
  return (
    <>
      <div>{value}</div>
      {previous !== value && <Box color="text-status-inactive">Was: {previous}</Box>}
    </>
  );
}

function columnsFor(direction: RuleDirection): TableProps.ColumnDefinition<ChangeRow>[] {
  return [
    {
      id: 'change',
      header: 'Change',
      cell: (row) => <StatusIndicator {...CHANGE_INDICATORS[row.kind]}>{row.kind}</StatusIndicator>,
    },
    {
      id: 'ruleId',
      header: 'Security group rule ID',
      cell: (row) => formatValue(row.rule.ruleId),
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => changedCell(row, (rule) => ruleTypeOf(rule).label),
    },
    { id: 'protocol', header: 'Protocol', cell: (row) => changedCell(row, formatProtocol) },
    { id: 'portRange', header: 'Port range', cell: (row) => changedCell(row, formatPortRange) },
    {
      id: 'source',
      header: direction === 'inbound' ? 'Source' : 'Destination',
      cell: (row) => changedCell(row, formatRuleSource),
    },
    {
      id: 'description',
      header: 'Description',
      cell: (row) => changedCell(row, (rule) => formatValue(rule.description)),
    },
  ];
}

interface PreviewRulesModalProps {
  direction: RuleDirection;
  changes: RuleChanges;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** "Preview changes" of the rule editors; mount it only while it is open. */
export function PreviewRulesModal({
  direction,
  changes,
  loading,
  onConfirm,
  onDismiss,
}: PreviewRulesModalProps) {
  const rows = toChangeRows(changes);
  return (
    <Modal
      visible
      size="max"
      header="Preview changes"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={loading}
              disabled={rows.length === 0}
              onClick={onConfirm}
            >
              Save rules
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Table
        variant="embedded"
        items={rows}
        trackBy="key"
        columnDefinitions={columnsFor(direction)}
        ariaLabels={{ tableLabel: 'Changes' }}
        empty={<EmptyState title="No changes" description="These rules match the saved rules." />}
      />
    </Modal>
  );
}
