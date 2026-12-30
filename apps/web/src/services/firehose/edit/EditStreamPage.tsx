import Alert from '@cloudscape-design/components/alert';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { OpenedForm } from '../../../components/OpenedForm';
import { RouterLink } from '../../../components/RouterLink';
import { firehosePaths } from '../firehose-paths';
import type { FirehoseStreamDetails } from '../firehose-types';
import { StreamState } from '../StreamState';

interface EditStreamPageProps {
  title: string;
  /** For a stream without these settings, which the address can still lead to. */
  findReasonAgainst?: (stream: FirehoseStreamDetails) => string | undefined;
  children: (stream: FirehoseStreamDetails) => ReactNode;
}

/** Playground knows the settings of a delivery to Amazon S3 or to an HTTP endpoint. */
export function findUnknownDestination({ destination }: FirehoseStreamDetails) {
  return destination.type === 'Other'
    ? `Playground has no settings for a stream that delivers to ${destination.label}.`
    : undefined;
}

/** Opens a form with the stream as it is now, and keeps that state for it. */
export function EditStreamPage({ title, findReasonAgainst, children }: EditStreamPageProps) {
  const { streamName = '' } = useParams();
  return (
    <StreamState name={streamName} needsFreshState>
      {(openedWith) => (
        <OpenedForm openedWith={openedWith}>
          {(stream) => {
            const reason = findReasonAgainst?.(stream);
            if (reason === undefined) return children(stream);
            return (
              <SpaceBetween size="l">
                <Header variant="h1">{title}</Header>
                <Alert type="info">
                  {reason}{' '}
                  <RouterLink href={firehosePaths.stream(stream.name, 'configuration')}>
                    Back to the configuration
                  </RouterLink>
                </Alert>
              </SpaceBetween>
            );
          }}
        </OpenedForm>
      )}
    </StreamState>
  );
}
