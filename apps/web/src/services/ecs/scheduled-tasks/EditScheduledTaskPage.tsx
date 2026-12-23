import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSubnets } from '../../ec2/shared/network-queries';
import { RequireCluster } from '../clusters/RequireCluster';
import type { NetworkSettings } from '../clusters/clusters-types';
import type { NetworkValues } from '../clusters/workload-form-model';
import { ecsPaths } from '../ecs-paths';
import { useScheduledTask, useUpdateScheduledTask } from './scheduled-tasks-queries';
import type { ScheduledTask } from './scheduled-tasks-types';
import { ScheduledTaskForm } from './ScheduledTaskForm';

/** Edit scheduled task, built without a capture. */
export function EditScheduledTaskPage() {
  const { cluster = '', rule = '' } = useParams();
  return (
    <RequireCluster clusterName={cluster}>
      <EditScheduledTask cluster={cluster} ruleName={rule} />
    </RequireCluster>
  );
}

function EditScheduledTask({ cluster, ruleName }: { cluster: string; ruleName: string }) {
  const scheduledTask = useScheduledTask(cluster, ruleName);
  // A rule names subnets only; the form needs the VPC they are in
  const subnets = useSubnets();

  if (isNotFound(scheduledTask.error)) {
    return (
      <NotFoundState
        title="Scheduled task not found"
        message={`The cluster ${cluster} has no scheduled task ${ruleName}.`}
        backHref={ecsPaths.cluster(cluster, 'scheduled-tasks')}
        backText="View scheduled tasks"
      />
    );
  }
  if (scheduledTask.error) {
    return (
      <ResourceErrorAlert
        error={scheduledTask.error}
        resourceLabel="scheduled task"
        onRetry={() => void scheduledTask.refetch()}
      />
    );
  }
  if (!scheduledTask.data || subnets.isPending) return <LoadingState text="Loading schedule" />;
  const { network } = scheduledTask.data;
  const vpcId =
    subnets.data?.find((subnet) => network?.subnets.includes(subnet.subnetId))?.vpcId ?? null;
  return (
    <LoadedEditForm
      cluster={cluster}
      scheduledTask={scheduledTask.data}
      initialNetwork={network && vpcId ? toNetworkValues(network, vpcId) : undefined}
    />
  );
}

function toNetworkValues(network: NetworkSettings, vpcId: string): NetworkValues {
  return {
    vpcId,
    subnetIds: network.subnets,
    securityGroupIds: network.securityGroups,
    assignPublicIp: network.assignPublicIp,
  };
}

interface LoadedEditFormProps {
  cluster: string;
  scheduledTask: ScheduledTask;
  /** None when the rule's subnets are gone: the form then starts from the default VPC. */
  initialNetwork?: NetworkValues;
}

function LoadedEditForm({ cluster, scheduledTask, initialNetwork }: LoadedEditFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { ruleName } = scheduledTask;
  const updateScheduledTask = useUpdateScheduledTask(cluster, ruleName);
  const listPath = ecsPaths.cluster(cluster, 'scheduled-tasks');

  return (
    <ScheduledTaskForm
      cluster={cluster}
      title={`Edit ${ruleName}`}
      submitLabel="Save changes"
      scheduledTask={scheduledTask}
      initialNetwork={initialNetwork}
      error={updateScheduledTask.error}
      isSubmitting={updateScheduledTask.isPending}
      onCancel={() => navigate(listPath)}
      onSubmit={(_ruleName, input) =>
        updateScheduledTask.mutate(input, {
          onSuccess: () => {
            notify({ type: 'success', content: `Scheduled task ${ruleName} was updated.` });
            navigate(listPath);
          },
          onError: (error) => reportError(error, 'Failed to update scheduled task'),
        })
      }
    />
  );
}
