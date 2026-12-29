import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useReportError } from '../../../shell/notifications';
import { useSplitPanel } from '../../../shell/split-panel';
import { formatTime } from '../cloudformation-format';
import { cloudformationPaths, DETECTION_SEARCH_PARAM } from '../cloudformation-paths';
import {
  cloudformationKeys,
  useDetectDrift,
  useDriftDetection,
  useResourceDrifts,
  useStack,
} from '../cloudformation-queries';
import type { DriftDetection, ResourceDrift, StackDetail } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { KeyValue } from '../components/StackSettings';
import { StackStatus } from '../components/StackStatus';
import { stackResourceHref } from '../resource-links';
import { driftBlocker } from '../stack-status';

const NOT_CHECKED = 'NOT_CHECKED';
const DETECTION_RUNNING = 'DETECTION_IN_PROGRESS';

function PhysicalId({ drift }: { drift: ResourceDrift }) {
  if (!drift.physicalId) return EMPTY_VALUE;
  const href = stackResourceHref({
    type: drift.type,
    physicalId: drift.physicalId,
    status: drift.status === 'DELETED' ? 'DELETE_COMPLETE' : 'CREATE_COMPLETE',
  });
  return href ? <RouterLink href={href}>{drift.physicalId}</RouterLink> : <>{drift.physicalId}</>;
}

function DifferencesTable({ drift }: { drift: ResourceDrift }) {
  return (
    <Table
      variant="embedded"
      items={drift.differences}
      trackBy="path"
      wrapLines
      resizableColumns
      ariaLabels={{ tableLabel: 'Differences' }}
      columnDefinitions={[
        {
          id: 'path',
          header: 'Property',
          cell: ({ path }) => path,
          isRowHeader: true,
          width: 260,
        },
        { id: 'type', header: 'Change', cell: ({ type }) => type, width: 140 },
        {
          id: 'expected',
          header: 'Expected value',
          cell: ({ expected }) => expected ?? EMPTY_VALUE,
          width: 320,
        },
        {
          id: 'actual',
          header: 'Current value',
          cell: ({ actual }) => actual ?? EMPTY_VALUE,
          width: 320,
        },
      ]}
      empty={
        <Box color="inherit">
          {drift.status === 'DELETED'
            ? 'The resource was deleted outside CloudFormation.'
            : 'The resource is as the template says.'}
        </Box>
      }
    />
  );
}

interface DriftOverviewProps {
  stack: StackDetail;
  detection: DriftDetection | undefined;
}

function DriftOverview({ stack, detection }: DriftOverviewProps) {
  return (
    <Container header={<Header variant="h2">Stack drift status</Header>}>
      <ColumnLayout columns={3} variant="text-grid">
        <KeyValue label="Drift status">
          <StackStatus
            status={detection?.status === DETECTION_RUNNING ? DETECTION_RUNNING : stack.driftStatus}
          />
        </KeyValue>
        <KeyValue label="Last drift check time">{formatTime(stack.lastDriftCheckTime)}</KeyValue>
        <KeyValue label="Stack">
          <RouterLink href={cloudformationPaths.stack(stack.id)}>{stack.name}</RouterLink>
        </KeyValue>
      </ColumnLayout>
    </Container>
  );
}

interface ResourceDriftsProps {
  stack: StackDetail;
  isDetecting: boolean;
}

function ResourceDrifts({ stack, isDetecting }: ResourceDriftsProps) {
  const query = useResourceDrifts(stack.id);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = query.data?.find(({ logicalId }) => logicalId === selectedKey);
  const { setOpen } = useSplitPanel(
    selected
      ? {
          header: `Logical ID: ${selected.logicalId}`,
          content: <DifferencesTable drift={selected} />,
        }
      : null,
  );
  const isChecked = stack.driftStatus !== null && stack.driftStatus !== NOT_CHECKED;

  return (
    <ListTable
      title="Resource drift status"
      label="resource drifts"
      description="Choose a resource to compare the values that the template expects with the current ones. Resources whose type has no drift detection are not in this list."
      source={query}
      columns={[
        {
          id: 'logicalId',
          header: 'Logical ID',
          cell: ({ logicalId }) => logicalId,
          sortingField: 'logicalId',
          isRowHeader: true,
          width: 200,
        },
        {
          id: 'physicalId',
          header: 'Physical ID',
          cell: (drift) => <PhysicalId drift={drift} />,
          sortingField: 'physicalId',
          width: 340,
        },
        {
          id: 'type',
          header: 'Type',
          cell: ({ type }) => type,
          sortingField: 'type',
          width: 220,
        },
        {
          id: 'status',
          header: 'Drift status',
          cell: ({ status }) => <StackStatus status={status} />,
          sortingField: 'status',
          width: 160,
        },
        {
          id: 'checkedTime',
          header: 'Last drift check time',
          cell: ({ checkedTime }) => formatTime(checkedTime),
          sortingField: 'checkedTime',
          width: 230,
        },
      ]}
      getKey={({ logicalId }) => logicalId}
      getSearchTexts={({ logicalId, physicalId, type, status }) => [
        logicalId,
        physicalId,
        type,
        status,
      ]}
      searchPlaceholder="Search resource drifts"
      emptyTitle={isDetecting || isChecked ? 'No results' : 'Not checked yet'}
      emptyDescription={
        isDetecting
          ? 'CloudFormation is comparing the resources with the template.'
          : isChecked
            ? 'No resource of this stack was checked.'
            : 'Choose Detect stack drift to compare the resources with the template.'
      }
      selection={{
        selectedKey,
        onSelect: (key) => {
          setSelectedKey(key);
          setOpen(true);
        },
      }}
    />
  );
}

/** "View drift results" of the stack actions: what was changed outside CloudFormation. */
export function DriftPage() {
  const { stackId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const reportError = useReportError();
  const { data: stack, error, refetch } = useStack(stackId);
  const detectDrift = useDetectDrift(stackId);
  const detectionId = searchParams.get(DETECTION_SEARCH_PARAM);
  const detectionQuery = useDriftDetection(detectionId);
  const detection = detectionQuery.data;
  const isDetecting = detectDrift.isPending || detection?.status === DETECTION_RUNNING;

  // The results of the stack are new once the detection has ended
  const finishedId = detection && detection.status !== DETECTION_RUNNING ? detection.id : null;
  useEffect(() => {
    if (finishedId === null) return;
    void queryClient.invalidateQueries({ queryKey: cloudformationKeys.stackAndParts(stackId) });
  }, [finishedId, queryClient, stackId]);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Stack not found"
        message="No stack with this name or ID exists."
        backHref={cloudformationPaths.stacks}
        backText="View all stacks"
      />
    );
  }
  const errorAlert = error && (
    <ResourceErrorAlert error={error} resourceLabel="the stack" onRetry={() => void refetch()} />
  );
  if (!stack) return errorAlert ?? <LoadingState text="Loading stack" />;
  const blocker = driftBlocker(stack);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Drift is a difference between a resource and the template, made outside CloudFormation."
        actions={
          <Button
            disabled={blocker !== null}
            disabledReason={blocker ?? undefined}
            loading={isDetecting}
            onClick={() =>
              detectDrift.mutate(undefined, {
                onSuccess: ({ id }) =>
                  setSearchParams({ [DETECTION_SEARCH_PARAM]: id }, { replace: true }),
                onError: (detectError) => reportError(detectError, 'Failed to detect drift'),
              })
            }
          >
            Detect stack drift
          </Button>
        }
      >
        Drifts
      </Header>
      {errorAlert}
      {detectionQuery.error && (
        <ResourceErrorAlert
          error={detectionQuery.error}
          resourceLabel="the state of the drift detection"
          onRetry={() => void detectionQuery.refetch()}
        />
      )}
      {detection?.status === 'DETECTION_FAILED' && (
        <Alert type="error" header="The drift detection failed">
          {detection.statusReason ?? 'CloudFormation gave no reason.'} The results below are those
          that it still found, or older ones.
        </Alert>
      )}
      <DriftOverview stack={stack} detection={detection} />
      {stack.driftStatus === null ? (
        <EmptyState title="No drift results" description="This stack has none." />
      ) : (
        <ResourceDrifts stack={stack} isDetecting={isDetecting} />
      )}
    </SpaceBetween>
  );
}
