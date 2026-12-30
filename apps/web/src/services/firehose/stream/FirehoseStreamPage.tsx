import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { DeleteStreamModal } from '../DeleteStreamModal';
import { firehosePaths, readStreamTab, STREAM_TABS } from '../firehose-paths';
import { isDeletable } from '../firehose-queries';
import type { FirehoseStreamDetails } from '../firehose-types';
import { StreamState } from '../StreamState';
import { ConfigurationTab } from './ConfigurationTab';
import { DemoDataSection } from './DemoDataSection';
import { MonitoringTab } from './MonitoringTab';
import { StreamDetails } from './StreamDetails';

function StreamContent({ stream }: { stream: FirehoseStreamDetails }) {
  const { tab } = useParams();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Firehose stream" />}
          actions={
            <Button disabled={!isDeletable(stream)} onClick={() => setIsDeleting(true)}>
              Delete Firehose stream
            </Button>
          }
        >
          {stream.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {stream.failure && (
          <Alert type="error" header="Firehose could not finish the last change">
            {stream.failure}
          </Alert>
        )}
        <StreamDetails stream={stream} />
        {!stream.kinesisSource && <DemoDataSection stream={stream} />}
        <Tabs
          ariaLabel="Firehose stream"
          activeTabId={readStreamTab(tab)}
          tabs={[
            {
              id: 'monitoring',
              label: STREAM_TABS.monitoring,
              content: <MonitoringTab stream={stream} />,
            },
            {
              id: 'configuration',
              label: STREAM_TABS.configuration,
              content: <ConfigurationTab stream={stream} />,
            },
          ]}
          onChange={({ detail }) =>
            navigate(firehosePaths.stream(stream.name, readStreamTab(detail.activeTabId)), {
              replace: true,
            })
          }
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteStreamModal
          name={stream.name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(firehosePaths.streams)}
        />
      )}
    </ContentLayout>
  );
}

export function FirehoseStreamPage() {
  const { streamName = '' } = useParams();
  return (
    <StreamState name={streamName}>{(stream) => <StreamContent stream={stream} />}</StreamState>
  );
}
