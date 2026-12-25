import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { ToolSessionsTable } from '../../tool-sessions/ToolSessionsTable';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { StatusCell } from '../components/StatusCell';
import { formatNetworkMode, toolDescription, toolName } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useBrowser, useDeleteBrowser } from '../tools-queries';
import type { Browser } from '../tools-types';

function recordingLocation(browser: Browser): string {
  const recording = browser.recording;
  if (!recording?.bucket) return EMPTY_VALUE;
  return `s3://${recording.bucket}/${recording.prefix ?? ''}`;
}

function BrowserDetails({ browser }: { browser: Browser }) {
  return (
    <Container header={<Header variant="h2">Browser details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: toolName(browser) },
          { label: 'Browser ID', value: browser.id },
          {
            label: 'Browser ARN',
            value: <CopyableValue label="Browser ARN" value={browser.arn} />,
          },
          { label: 'Status', value: <StatusCell status={browser.status} /> },
          { label: 'Type', value: browser.builtIn ? 'Built-in' : 'Custom' },
          { label: 'Description', value: toolDescription(browser) },
          { label: 'Network mode', value: formatNetworkMode(browser.networkMode) },
          { label: 'Execution role', value: browser.executionRoleArn ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(browser.createdAt) },
          { label: 'Last updated', value: formatDateTime(browser.lastUpdatedAt) },
        ]}
      />
    </Container>
  );
}

function SessionRecording({ browser }: { browser: Browser }) {
  return (
    <Container header={<Header variant="h2">Session recording</Header>}>
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Recording', value: browser.recording?.enabled ? 'Enabled' : 'Disabled' },
          { label: 'S3 location', value: recordingLocation(browser) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. The built-in browser cannot be deleted. */
export function BrowserDetailsPage() {
  const { browserId = '' } = useParams();
  const navigate = useNavigate();
  const { data: browser, error, isPending, refetch } = useBrowser(browserId);
  const deleteBrowser = useDeleteBrowser();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Browser not found"
        message={`Browser ${browserId} does not exist in the emulator.`}
        backHref={toolsPaths.browser()}
        backText="Go to Browser"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="browser" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !browser) return <LoadingState text="Loading browser" />;
    return (
      <SpaceBetween size="l">
        <BrowserDetails browser={browser} />
        <SessionRecording browser={browser} />
        <ToolSessionsTable
          tool="browser"
          toolId={browser.id}
          description="The emulator only keeps the sessions. It opens no web pages in them, so there is no live view."
          renderId={({ id }) => id}
        />
        {/* The service keeps no tags for the built-in browser */}
        {!browser.builtIn && <ResourceTags arn={browser.arn} resourceType="browser" />}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            browser &&
            !browser.builtIn && <Button onClick={() => setIsDeleting(true)}>Delete</Button>
          }
        >
          {browser ? toolName(browser) : browserId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && browser && (
        <DeleteResourceModal
          label="browser"
          title="Browser"
          name={browser.name}
          isDeleting={deleteBrowser.isPending}
          deleteResource={() => deleteBrowser.mutateAsync(browser.id)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.browser())}
        />
      )}
    </ContentLayout>
  );
}
