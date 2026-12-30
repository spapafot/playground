import type { ReactNode } from 'react';

import { isNotFound } from '../../api/client';
import { freshData } from '../../api/fresh-data';
import { LoadingState } from '../../components/LoadingState';
import { NotFoundState } from '../../components/NotFoundState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { firehosePaths } from './firehose-paths';
import { useFirehoseStream } from './firehose-queries';
import type { FirehoseStreamDetails } from './firehose-types';

interface StreamStateProps {
  name: string;
  /** For a form: waits for a state that was read after the page opened. */
  needsFreshState?: boolean;
  children: (stream: FirehoseStreamDetails) => ReactNode;
}

/** The loading, error and not found states of every page about one Firehose stream. */
export function StreamState({ name, needsFreshState = false, children }: StreamStateProps) {
  const query = useFirehoseStream(name);
  const stream = needsFreshState ? freshData(query) : query.data;

  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Firehose stream not found"
        message={`There is no Firehose stream ${name}. It may have been deleted.`}
        backHref={firehosePaths.streams}
        backText="Firehose streams"
      />
    );
  }
  if (stream) return <>{children(stream)}</>;
  if (query.error && !query.isFetching) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="the Firehose stream"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading Firehose stream" />;
}
