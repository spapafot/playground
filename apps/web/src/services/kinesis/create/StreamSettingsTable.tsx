import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import { CAPACITY_MODE_LABELS } from '../kinesis-format';
import type { StreamDraft } from './stream-draft';

interface SettingRow {
  setting: string;
  value: string;
}

/** What a new stream starts with. The form sets some of it, the rest is the same for each one. */
function toRows({ capacityMode, shardCount, maxRecordSizeKib }: StreamDraft): SettingRow[] {
  return [
    { setting: 'Capacity mode', value: CAPACITY_MODE_LABELS[capacityMode] },
    ...(capacityMode === 'PROVISIONED'
      ? [{ setting: 'Provisioned shards', value: shardCount || EMPTY_VALUE }]
      : []),
    { setting: 'Data retention period', value: '1 day' },
    { setting: 'Server-side encryption', value: 'Disabled' },
    { setting: 'Monitoring enhanced metrics', value: 'Disabled' },
    { setting: 'Data stream sharing policy', value: 'No policy' },
    {
      setting: 'Maximum record size',
      value: maxRecordSizeKib ? `${maxRecordSizeKib} KiB` : EMPTY_VALUE,
    },
  ];
}

export function StreamSettingsTable({ draft }: { draft: StreamDraft }) {
  return (
    <Table
      items={toRows(draft)}
      trackBy="setting"
      ariaLabels={{ tableLabel: 'Data stream settings' }}
      header={
        <Header
          variant="h2"
          description="You can edit the settings after the data stream has been created and is in the active status."
        >
          Data stream settings
        </Header>
      }
      columnDefinitions={[
        { id: 'setting', header: 'Setting', cell: (row) => row.setting, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (row) => row.value },
        {
          id: 'editable',
          header: 'Editable after creation',
          cell: () => <StatusIndicator type="success">Yes</StatusIndicator>,
        },
      ]}
    />
  );
}
