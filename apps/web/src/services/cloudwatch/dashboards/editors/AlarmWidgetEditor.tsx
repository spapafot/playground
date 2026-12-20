import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { alarmStateDisplay } from '../../alarms/alarm-format';
import { useAlarms } from '../../alarms/alarms-queries';
import { alarmNameFromArn } from '../widgets/AlarmWidgetBody';
import { EditorModal } from './EditorModal';

interface AlarmWidgetEditorProps {
  initialTitle: string;
  initialAlarmArns: readonly string[];
  isNew: boolean;
  onSubmit: (title: string, alarmArns: string[]) => void;
  onDismiss: () => void;
}

/** Alarm status widget: a title and the alarms to show (built without a capture). */
export function AlarmWidgetEditor({
  initialTitle,
  initialAlarmArns,
  isNew,
  onSubmit,
  onDismiss,
}: AlarmWidgetEditorProps) {
  const alarms = useAlarms();
  const [title, setTitle] = useState(initialTitle);
  const [selectedArns, setSelectedArns] = useState<readonly string[]>(initialAlarmArns);
  const [filterText, setFilterText] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errorText =
    isSubmitted && selectedArns.length === 0 ? 'Choose at least one alarm.' : undefined;
  const items = (alarms.data ?? []).filter((alarm) =>
    alarm.name.toLowerCase().includes(filterText.trim().toLowerCase()),
  );
  // Alarms the widget lists that no longer exist stay selected until they are cleared
  const missingArns = selectedArns.filter(
    (arn) => !(alarms.data ?? []).some((alarm) => alarm.arn === arn),
  );

  return (
    <EditorModal
      header={isNew ? 'Add alarm status widget' : 'Edit alarm status widget'}
      submitText={isNew ? 'Create widget' : 'Update widget'}
      onDismiss={onDismiss}
      onSubmit={() => {
        setIsSubmitted(true);
        if (selectedArns.length > 0) onSubmit(title.trim() || 'Alarm status', [...selectedArns]);
      }}
    >
      <SpaceBetween size="l">
        <FormField
          label={
            <>
              Widget title - <i>optional</i>
            </>
          }
        >
          <Input
            value={title}
            placeholder="Alarm status"
            ariaLabel="Widget title"
            onChange={({ detail }) => setTitle(detail.value)}
          />
        </FormField>
        {/* A form field would label every selection checkbox "Alarms" */}
        <Table
          variant="embedded"
          selectionType="multi"
          items={items}
          trackBy="arn"
          selectedItems={items.filter((alarm) => selectedArns.includes(alarm.arn))}
          onSelectionChange={({ detail }) => {
            const shownArns = new Set(items.map((alarm) => alarm.arn));
            setSelectedArns([
              ...selectedArns.filter((arn) => !shownArns.has(arn)),
              ...detail.selectedItems.map((alarm) => alarm.arn),
            ]);
          }}
          loading={alarms.isPending}
          loadingText="Loading alarms"
          ariaLabels={{
            tableLabel: 'Alarms',
            selectionGroupLabel: 'Select alarms',
            allItemsSelectionLabel: () => 'Select all alarms',
            itemSelectionLabel: (_, alarm) => alarm.name,
          }}
          header={<Header variant="h3">Alarms</Header>}
          filter={
            <TextFilter
              filteringText={filterText}
              filteringPlaceholder="Find alarms"
              filteringAriaLabel="Find alarms"
              onChange={({ detail }) => setFilterText(detail.filteringText)}
            />
          }
          empty={
            <EmptyState
              title="No alarms"
              description={alarms.isError ? alarms.error.message : 'There are no alarms to show.'}
            />
          }
          columnDefinitions={[
            { id: 'name', header: 'Name', cell: (alarm) => alarm.name, isRowHeader: true },
            {
              id: 'state',
              header: 'State',
              cell: (alarm) => {
                const display = alarmStateDisplay(alarm.state);
                return <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>;
              },
            },
          ]}
        />
        {errorText && <StatusIndicator type="error">{errorText}</StatusIndicator>}
        {missingArns.length > 0 && (
          <StatusIndicator type="warning">
            {`The widget also lists ${missingArns.map(alarmNameFromArn).join(', ')}, which no longer ${missingArns.length === 1 ? 'exists' : 'exist'}.`}
          </StatusIndicator>
        )}
      </SpaceBetween>
    </EditorModal>
  );
}
