import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatCpuMemory, formatEcsStatus, statusIndicatorType } from '../clusters/clusters-format';
import { useSetTaskTags, useTask } from '../clusters/clusters-queries';
import type { TaskContainer, TaskDetail } from '../clusters/clusters-types';
import { ResourceTagsTab } from '../clusters/ResourceTagsTab';
import { ecsPaths, readTab, TASK_TAB_IDS, type TaskTabId } from '../ecs-paths';
import { WorkloadLogsTab } from '../logs/WorkloadLogsTab';
import { StopTasksModal } from './StopTasksModal';
import { TaskNetworkingTab } from './TaskNetworkingTab';
import { TaskVolumesTab } from './TaskVolumesTab';

const STOPPED = 'STOPPED';

function StatusValue({ status }: { status: string | null }) {
  if (!status) return <>{EMPTY_VALUE}</>;
  return (
    <StatusIndicator type={statusIndicatorType(status)}>{formatEcsStatus(status)}</StatusIndicator>
  );
}

function formatPlatform(task: TaskDetail): string {
  if (!task.platformFamily && !task.cpuArchitecture) return EMPTY_VALUE;
  const architecture = task.cpuArchitecture?.toUpperCase() ?? EMPTY_VALUE;
  return `${task.platformFamily ?? EMPTY_VALUE}/${architecture}`;
}

function TaskOverview({ task }: { task: TaskDetail }) {
  const isStopped = task.lastStatus === STOPPED;
  return (
    <Container header={<Header variant="h2">Task overview</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'ARN', value: <CopyableValue label="ARN" value={task.taskArn} /> },
          { label: 'Last status', value: <StatusValue status={task.lastStatus} /> },
          { label: 'Desired status', value: formatEcsStatus(task.desiredStatus) },
          { label: 'Health status', value: formatEcsStatus(task.healthStatus) },
          { label: 'Created at', value: formatDateTime(task.createdAt) },
          { label: 'Started at', value: formatDateTime(task.startedAt) },
          ...(isStopped
            ? [
                { label: 'Stopped at', value: formatDateTime(task.stoppedAt) },
                { label: 'Stopped reason', value: task.stoppedReason ?? EMPTY_VALUE },
                { label: 'Stop code', value: task.stopCode ?? EMPTY_VALUE },
              ]
            : []),
        ]}
      />
    </Container>
  );
}

function ConfigurationTab({ task }: { task: TaskDetail }) {
  const network = task.network;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Operating system/Architecture', value: formatPlatform(task) },
            { label: 'CPU | Memory', value: formatCpuMemory(task.cpu, task.memory) },
            { label: 'Platform version', value: task.platformVersion ?? EMPTY_VALUE },
            {
              label: 'Launch type',
              value: task.capacityProviderName ?? task.launchType ?? EMPTY_VALUE,
            },
            {
              label: 'Task definition: revision',
              value: task.taskDefinition ? (
                <RouterLink href={ecsPaths.taskDefinition(task.taskDefinition)}>
                  {task.taskDefinition}
                </RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Cluster',
              value: (
                <RouterLink href={ecsPaths.cluster(task.clusterName)}>
                  {task.clusterName}
                </RouterLink>
              ),
            },
            { label: 'Started by', value: task.startedBy ?? EMPTY_VALUE },
            { label: 'Task group', value: task.group ?? EMPTY_VALUE },
            { label: 'Availability Zone', value: task.availabilityZone ?? EMPTY_VALUE },
            ...(network
              ? [
                  { label: 'Private IP', value: network.privateIpv4Address ?? EMPTY_VALUE },
                  { label: 'Subnet ID', value: network.subnetId ?? EMPTY_VALUE },
                  { label: 'ENI ID', value: network.networkInterfaceId ?? EMPTY_VALUE },
                ]
              : []),
          ]}
        />
      </Container>
      <Table<TaskContainer>
        items={task.containers}
        trackBy="name"
        header={<Header counter={`(${task.containers.length})`}>Containers</Header>}
        columnDefinitions={[
          { id: 'name', header: 'Container name', cell: (row) => row.name, isRowHeader: true },
          { id: 'image', header: 'Image URI', cell: (row) => row.image ?? EMPTY_VALUE },
          {
            id: 'status',
            header: 'Status',
            cell: (row) => <StatusValue status={row.lastStatus} />,
          },
          {
            id: 'health',
            header: 'Health status',
            cell: (row) => formatEcsStatus(row.healthStatus),
          },
          {
            id: 'essential',
            header: 'Essential',
            cell: (row) => (row.essential === null ? EMPTY_VALUE : row.essential ? 'Yes' : 'No'),
          },
          {
            id: 'exitCode',
            header: 'Exit code',
            cell: (row) => (row.exitCode === null ? EMPTY_VALUE : row.exitCode),
          },
          { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? EMPTY_VALUE },
        ]}
        empty={<EmptyState title="No containers" description="No containers to display." />}
      />
    </SpaceBetween>
  );
}

function TaskTagsTab({ cluster, task }: { cluster: string; task: TaskDetail }) {
  const saveTags = useSetTaskTags(cluster, task.taskId);
  // The emulator, like ECS, refuses tag changes on a stopped task and drops its tags
  return (
    <ResourceTagsTab
      resourceName={task.taskId}
      tags={task.tags}
      saveTags={saveTags}
      manageDisabledReason={
        task.lastStatus === STOPPED ? "A stopped task's tags can't be changed." : undefined
      }
    />
  );
}

/** The task page, built without a capture. It polls while the task is on its way. */
export function TaskPage() {
  const { cluster = '', task: taskId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: task, error, isPending, refetch } = useTask(cluster, taskId);
  const [isStopping, setIsStopping] = useState(false);
  const activeTab = readTab(searchParams, TASK_TAB_IDS);
  const canStop = task !== undefined && task.desiredStatus !== STOPPED;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Task not found"
        message={`The task ${taskId} does not exist in the cluster ${cluster}. Stopped tasks are kept for a short time only.`}
        backHref={ecsPaths.cluster(cluster, 'tasks')}
        backText="View tasks"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="task" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !task) return <LoadingState text="Loading task" />;
    return (
      <SpaceBetween size="l">
        <TaskOverview task={task} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(ecsPaths.task(cluster, taskId, detail.activeTabId as TaskTabId), {
              replace: true,
            })
          }
          tabs={[
            {
              id: 'configuration',
              label: 'Configuration',
              content: <ConfigurationTab task={task} />,
            },
            {
              id: 'logs',
              label: 'Logs',
              content: (
                <WorkloadLogsTab workload={{ cluster, taskId }} containers={task.containers} />
              ),
            },
            {
              id: 'networking',
              label: 'Networking',
              content: <TaskNetworkingTab task={task} />,
            },
            { id: 'volumes', label: 'Volumes', content: <TaskVolumesTab task={task} /> },
            { id: 'tags', label: 'Tags', content: <TaskTagsTab cluster={cluster} task={task} /> },
          ]}
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Task" />}
          actions={
            <Button disabled={!canStop} onClick={() => setIsStopping(true)}>
              Stop
            </Button>
          }
        >
          {taskId}
        </Header>
      }
    >
      {renderContent()}
      {isStopping && (
        <StopTasksModal
          cluster={cluster}
          taskIds={[taskId]}
          onDismiss={() => setIsStopping(false)}
        />
      )}
    </ContentLayout>
  );
}
