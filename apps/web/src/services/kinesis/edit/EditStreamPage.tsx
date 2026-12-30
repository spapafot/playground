import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { OpenedForm } from '../../../components/OpenedForm';
import type { DataStreamDetails } from '../kinesis-types';
import { StreamState } from '../StreamState';

/** Opens a form with the stream as it is now, and keeps that state for it. */
export function EditStreamPage({
  children,
}: {
  children: (stream: DataStreamDetails) => ReactNode;
}) {
  const { streamName = '' } = useParams();
  return (
    <StreamState name={streamName} needsFreshState>
      {(stream) => <OpenedForm openedWith={stream}>{children}</OpenedForm>}
    </StreamState>
  );
}
