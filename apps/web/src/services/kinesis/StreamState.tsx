import type { ReactNode } from 'react';

import { isNotFound } from '../../api/client';
import { freshData } from '../../api/fresh-data';
import { LoadingState } from '../../components/LoadingState';
import { NotFoundState } from '../../components/NotFoundState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { kinesisPaths } from './kinesis-paths';
import { useDataStream } from './kinesis-queries';
import type { DataStreamDetails } from './kinesis-types';

interface StreamStateProps {
  name: string;
  /** For a form: waits for a state that was read after the page opened. */
  needsFreshState?: boolean;
  children: (stream: DataStreamDetails) => ReactNode;
}

/** The loading, error and not found states of every page about one data stream. */
export function StreamState({ name, needsFreshState = false, children }: StreamStateProps) {
  const query = useDataStream(name);
  const stream = needsFreshState ? freshData(query) : query.data;

  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Data stream not found"
        message={`There is no data stream ${name}. It may have been deleted.`}
        backHref={kinesisPaths.dataStreams}
        backText="Data streams"
      />
    );
  }
  if (stream) return <>{children(stream)}</>;
  if (query.error && !query.isFetching) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="the data stream"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading data stream" />;
}
