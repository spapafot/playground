import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { DataStream } from '../kinesis-types';
import { PositionForm } from './PositionForm';
import { RecordsTable } from './RecordsTable';
import { EMPTY_POSITION, findPositionError, toReadPosition } from './starting-position';
import { useRecordReader } from './use-record-reader';

export function DataViewerTab({ stream }: { stream: DataStream }) {
  const [draft, setDraft] = useState(EMPTY_POSITION);
  const [showErrors, setShowErrors] = useState(false);
  const reader = useRecordReader(stream.name);
  const positionError = findPositionError(draft);

  function getRecords(): void {
    setShowErrors(true);
    if (positionError) return;
    reader.start(draft.shardId, draft.position, toReadPosition(draft));
  }

  return (
    <SpaceBetween size="l">
      <PositionForm
        stream={stream}
        draft={draft}
        errorText={showErrors ? positionError : undefined}
        isReading={reader.isReading}
        onChange={(changed) => {
          setDraft(changed);
          if (changed.position !== draft.position) setShowErrors(false);
        }}
        onSubmit={getRecords}
      />
      <RecordsTable reader={reader} />
    </SpaceBetween>
  );
}
