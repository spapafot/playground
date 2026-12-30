import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Grid from '@cloudscape-design/components/grid';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import type { StreamRecord } from '../kinesis-types';
import { decodeRecord, recordJson } from './record-data';

const VISIBLE_ROWS = 10;

interface RecordDataModalProps {
  record: StreamRecord;
  shardId: string;
  onDismiss: () => void;
}

export function RecordDataModal({ record, shardId, onDismiss }: RecordDataModalProps) {
  const [view, setView] = useState<'raw' | 'json'>('raw');
  const content = decodeRecord(record.data);
  const json = recordJson(content);
  const shownText = view === 'json' && json !== null ? json : content.text;

  return (
    <Modal
      visible
      size="large"
      header="Record data"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <KeyValuePairs
          items={[
            { label: 'Sequence number', value: record.sequenceNumber },
            { label: 'Shard ID', value: shardId },
          ]}
        />
        {content.isBinary && (
          <Alert type="info">The data of this record is not text, so it is shown as base64.</Alert>
        )}
        <Grid gridDefinition={[{ colspan: 8 }, { colspan: 4 }]}>
          <SegmentedControl
            label="View"
            selectedId={view}
            options={[
              { id: 'raw', text: 'Raw data' },
              {
                id: 'json',
                text: 'JSON',
                disabled: json === null,
                disabledReason: json === null ? 'The data is not JSON.' : undefined,
              },
            ]}
            onChange={({ detail }) => setView(detail.selectedId === 'json' ? 'json' : 'raw')}
          />
          <Box float="right">
            <CopyToClipboard
              copyButtonText="Copy"
              textToCopy={shownText}
              copySuccessText="Data copied"
              copyErrorText="Failed to copy the data"
            />
          </Box>
        </Grid>
        <Textarea ariaLabel="Data" value={shownText} readOnly rows={VISIBLE_ROWS} />
      </SpaceBetween>
    </Modal>
  );
}
