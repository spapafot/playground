import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { ecsPaths, TASK_DEFINITION_SEARCH_PARAM } from '../ecs-paths';
import { formatRevisionName } from './task-definitions-format';
import { useDeployClusters } from './task-definitions-queries';

export type DeployAction = 'create-service' | 'run-task';

const ACTION_PURPOSES: Record<DeployAction, string> = {
  'create-service': 'to create a service from',
  'run-task': 'to run a task from',
};

interface ChooseClusterModalProps {
  action: DeployAction;
  family: string;
  revision: number;
  onDismiss: () => void;
}

/**
 * Deploy's first step (built without a capture): the console's Run task and Create service pages
 * live inside a cluster, so the cluster is chosen first and the revision travels in the URL.
 */
export function ChooseClusterModal({
  action,
  family,
  revision,
  onDismiss,
}: ChooseClusterModalProps) {
  const navigate = useNavigate();
  const clusters = useDeployClusters(true);
  const [clusterName, setClusterName] = useState<string | null>(null);
  const activeClusters = (clusters.data ?? []).filter((cluster) => cluster.status === 'ACTIVE');
  const taskDefinition = formatRevisionName(family, revision);

  function deploy(): void {
    if (!clusterName) return;
    const path =
      action === 'run-task' ? ecsPaths.runTask(clusterName) : ecsPaths.createService(clusterName);
    navigate(`${path}?${TASK_DEFINITION_SEARCH_PARAM}=${encodeURIComponent(taskDefinition)}`);
  }

  return (
    <Modal
      visible
      header="Choose a cluster"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!clusterName} onClick={deploy}>
              Continue
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>
          Choose the cluster {ACTION_PURPOSES[action]} <Box variant="strong">{taskDefinition}</Box>.
        </Box>
        <FormField
          label="Existing cluster"
          constraintText={
            clusters.isSuccess && activeClusters.length === 0 ? (
              <>
                No clusters. <RouterLink href={ecsPaths.createCluster}>Create cluster</RouterLink>
              </>
            ) : undefined
          }
        >
          <Select
            selectedOption={clusterName ? { value: clusterName, label: clusterName } : null}
            options={activeClusters.map((cluster) => ({
              value: cluster.clusterName,
              label: cluster.clusterName,
            }))}
            placeholder="Choose a cluster"
            statusType={clusters.isPending ? 'loading' : clusters.isError ? 'error' : 'finished'}
            loadingText="Loading clusters"
            errorText={clusters.error?.message}
            recoveryText="Retry"
            onLoadItems={() => void clusters.refetch()}
            empty="No clusters"
            ariaLabel="Existing cluster"
            onChange={({ detail }) => setClusterName(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
