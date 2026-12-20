import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ALARM_STATE_DISPLAY } from '../alarm-format';
import { useSnsTopics } from '../alarms-queries';
import {
  actionTypeLabel,
  actionsByState,
  describeActionTarget,
  type AlarmActionArns,
} from './alarm-actions-model';

interface AlarmActionsTableProps {
  actions: AlarmActionArns;
  /** Shown under the header, for example whether the actions are enabled. */
  description?: string;
  headerActions?: ReactNode;
  variant?: 'embedded' | 'container';
}

/** Every action of an alarm with its trigger, type and target. */
export function AlarmActionsTable({
  actions,
  description,
  headerActions,
  variant = 'embedded',
}: AlarmActionsTableProps) {
  const topicNames = new Map((useSnsTopics().data ?? []).map((topic) => [topic.arn, topic.name]));
  const items = actionsByState(actions);
  return (
    <Table
      items={items}
      variant={variant}
      header={
        <Header counter={`(${items.length})`} description={description} actions={headerActions}>
          Actions
        </Header>
      }
      ariaLabels={{ tableLabel: 'Alarm actions' }}
      empty={<EmptyState title="No actions" description="This alarm takes no actions." />}
      columnDefinitions={[
        {
          id: 'state',
          header: 'Alarm state trigger',
          cell: (action) => ALARM_STATE_DISPLAY[action.state].triggerLabel,
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (action) => actionTypeLabel(action.arn) },
        {
          id: 'action',
          header: 'Action',
          cell: (action) => describeActionTarget(action.arn, { topics: topicNames }),
        },
        { id: 'arn', header: 'ARN', cell: (action) => action.arn },
      ]}
    />
  );
}
