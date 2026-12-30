import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { DeleteStreamModal } from '../DeleteStreamModal';
import { kinesisPaths, readStreamTab, STREAM_TABS, type StreamTabId } from '../kinesis-paths';
import type { DataStreamDetails } from '../kinesis-types';
import { StreamState } from '../StreamState';
import { DataViewerTab } from '../viewer/DataViewerTab';
import { ConfigurationTab } from './ConfigurationTab';
import { ConsumersTab } from './ConsumersTab';
import { MonitoringTab } from './MonitoringTab';
import { SharingPolicyTab } from './SharingPolicyTab';
import { StreamSummary } from './StreamSummary';

function tabContents(stream: DataStreamDetails): Record<StreamTabId, ReactNode> {
  return {
    consumers: <ConsumersTab stream={stream} />,
    monitoring: <MonitoringTab streamName={stream.name} />,
    configuration: <ConfigurationTab stream={stream} />,
    'data-viewer': <DataViewerTab stream={stream} />,
    sharing: <SharingPolicyTab streamName={stream.name} />,
  };
}

function StreamContent({ stream }: { stream: DataStreamDetails }) {
  const { tab } = useParams();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const contents = tabContents(stream);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Data stream" />}
          actions={
            <Button disabled={stream.status === 'DELETING'} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
          }
        >
          {stream.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <StreamSummary stream={stream} />
        <Tabs
          ariaLabel="Data stream"
          activeTabId={readStreamTab(tab)}
          tabs={(Object.keys(STREAM_TABS) as StreamTabId[]).map((id) => ({
            id,
            label: STREAM_TABS[id],
            content: contents[id],
            // The records that were read stay while the user looks something up on another tab
            contentRenderStrategy: id === 'data-viewer' ? ('lazy' as const) : ('active' as const),
          }))}
          onChange={({ detail }) =>
            navigate(kinesisPaths.stream(stream.name, readStreamTab(detail.activeTabId)), {
              replace: true,
            })
          }
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteStreamModal
          stream={stream}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(kinesisPaths.dataStreams)}
        />
      )}
    </ContentLayout>
  );
}

export function DataStreamPage() {
  const { streamName = '' } = useParams();
  return (
    <StreamState name={streamName}>{(stream) => <StreamContent stream={stream} />}</StreamState>
  );
}
