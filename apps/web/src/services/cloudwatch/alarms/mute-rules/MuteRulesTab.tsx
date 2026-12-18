import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../components/ResourceTable';
import { RouterLink } from '../../../../components/RouterLink';
import { formatUtcDateTime } from '../../metrics/metrics-format';
import { alarmPaths } from '../alarm-paths';
import { useDeleteMuteRule, useMuteRules } from '../alarms-queries';
import type { MuteRuleSummary } from '../alarms-types';
import { muteRuleStatusDisplay, muteTypeLabel } from './mute-rule-model';

/** The Mute rules tab of the alarm list (built without a capture). */
export function MuteRulesTab() {
  const navigate = useNavigate();
  const query = useMuteRules();
  const deleteMuteRule = useDeleteMuteRule();
  // The name lives in the dialog's own state, so a refreshed list can't close it early
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const createButton = (
    <Button onClick={() => navigate(alarmPaths.createMuteRule)}>Create mute rule</Button>
  );

  return (
    <>
      <ResourceTable<MuteRuleSummary>
        title="Mute rules"
        variant="container"
        query={query}
        isSelectable
        description="Mute rules hold back the actions of alarms on a schedule, for example during maintenance. The alarms still change state."
        getKey={(rule) => rule.name}
        getName={(rule) => rule.name}
        getSearchTexts={(rule) => [rule.name, rule.status ?? '', rule.muteType ?? '']}
        emptyTitle="No mute rules"
        emptyDescription="Create a mute rule to silence alarm actions on a schedule."
        emptyAction={createButton}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (rule) => (
              <RouterLink href={alarmPaths.muteRule(rule.name)}>{rule.name}</RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (rule) => {
              const status = muteRuleStatusDisplay(rule.status);
              return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
            },
          },
          { id: 'type', header: 'Schedule type', cell: (rule) => muteTypeLabel(rule.muteType) },
          {
            id: 'expire',
            header: 'Expire date (UTC)',
            cell: (rule) => (rule.expireDate ? formatUtcDateTime(rule.expireDate) : '-'),
          },
          {
            id: 'updated',
            header: 'Last updated (UTC)',
            cell: (rule) => formatUtcDateTime(rule.lastUpdatedTimestamp),
          },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeletingName(selected.name)}>
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(alarmPaths.createMuteRule)}>
              Create mute rule
            </Button>
          </SpaceBetween>
        )}
      />
      {deletingName !== null && (
        <DeleteResourceModal
          resourceType="mute rule"
          name={deletingName}
          deletion={deleteMuteRule}
          variables={deletingName}
          onDismiss={() => setDeletingName(null)}
        >
          The alarms it targets go back to taking their actions on every state change.
        </DeleteResourceModal>
      )}
    </>
  );
}
