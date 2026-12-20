import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { formatUtcDateTime } from '../../metrics/metrics-format';
import { alarmPaths } from '../alarm-paths';
import { useAlarms, useDeleteMuteRule, useMuteRule } from '../alarms-queries';
import { formatDuration, muteRuleStatusDisplay, muteTypeLabel } from './mute-rule-model';

/** One mute rule (built without a capture): its schedule and the alarms it mutes. */
export function MuteRuleDetailPage() {
  const name = useParams().rule ?? '';
  const navigate = useNavigate();
  const rule = useMuteRule(name);
  const alarms = useAlarms();
  const deleteMuteRule = useDeleteMuteRule();
  const [isDeleting, setIsDeleting] = useState(false);

  if (rule.isPending) return <LoadingState text="Loading mute rule" />;
  if (rule.error) {
    return isNotFound(rule.error) ? (
      <NotFoundState
        title="Mute rule not found"
        message={`The mute rule ${name} does not exist.`}
        backHref={alarmPaths.muteRules}
        backText="View all mute rules"
      />
    ) : (
      <ResourceErrorAlert
        error={rule.error}
        resourceLabel="mute rule"
        onRetry={() => void rule.refetch()}
      />
    );
  }

  const muteRule = rule.data;
  const status = muteRuleStatusDisplay(muteRule.status);
  const existingAlarms = alarms.data ? new Set(alarms.data.map((alarm) => alarm.name)) : null;
  const targets = muteRule.alarmNames.map((alarmName) => ({ alarmName }));

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleting(true)}>Delete</Button>
            <Button onClick={() => navigate(alarmPaths.editMuteRule(muteRule.name))}>Edit</Button>
          </SpaceBetween>
        }
      >
        {muteRule.name}
      </Header>
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: muteRule.name },
            { label: 'Description', value: muteRule.description ?? '-' },
            {
              label: 'Status',
              value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
            },
            { label: 'Schedule type', value: muteTypeLabel(muteRule.muteType) },
            { label: 'Schedule', value: muteRule.expression || '-' },
            { label: 'Duration', value: formatDuration(muteRule.duration) },
            { label: 'Time zone', value: muteRule.timezone },
            {
              label: 'Start date (UTC)',
              value: muteRule.startDate ? formatUtcDateTime(muteRule.startDate) : '-',
            },
            {
              label: 'Expire date (UTC)',
              value: muteRule.expireDate ? formatUtcDateTime(muteRule.expireDate) : '-',
            },
            {
              label: 'Last updated (UTC)',
              value: formatUtcDateTime(muteRule.lastUpdatedTimestamp),
            },
            { label: 'ARN', value: <CopyableValue label="ARN" value={muteRule.arn} /> },
          ]}
        />
      </Container>
      <Table
        items={targets}
        trackBy="alarmName"
        header={<Header counter={`(${targets.length})`}>Target alarms</Header>}
        ariaLabels={{ tableLabel: 'Target alarms' }}
        empty={<EmptyState title="No alarms" description="This rule mutes no alarm." />}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Alarm name',
            cell: ({ alarmName }) =>
              // A rule keeps naming an alarm after the alarm is deleted
              !existingAlarms || existingAlarms.has(alarmName) ? (
                <RouterLink href={cloudwatchPaths.alarm(alarmName)}>{alarmName}</RouterLink>
              ) : (
                `${alarmName} (deleted)`
              ),
            isRowHeader: true,
          },
        ]}
      />
      {isDeleting && (
        <DeleteResourceModal
          resourceType="mute rule"
          name={muteRule.name}
          deletion={deleteMuteRule}
          variables={muteRule.name}
          onDeleted={() => navigate(alarmPaths.muteRules)}
          onDismiss={() => setIsDeleting(false)}
        >
          The alarms it targets go back to taking their actions on every state change.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}
