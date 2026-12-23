import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { TASK_DEFINITION_SEARCH_PARAM } from '../ecs-paths';
import { useCluster, useTaskDefinition, useTaskDefinitionRevisions } from './clusters-queries';
import type { ComputeInput, NetworkSettings, TaskDefinitionDetail } from './clusters-types';
import {
  activeRevisions,
  ALWAYS_LATEST,
  DEFAULT_NETWORK,
  defaultCompute,
  hasComputeErrors,
  needsNetwork,
  parseTaskDefinitionParam,
  taskDefinitionValue,
  toComputeInput,
  toNetworkInput,
  validateCompute,
  validateNetwork,
  type ComputeValues,
  type NetworkValues,
  type StrategyErrors,
  type TaskDefinitionChoice,
} from './workload-form-model';

const NO_ERRORS: StrategyErrors = { rows: [], strategy: null };
const FARGATE_PROVIDERS = ['FARGATE', 'FARGATE_SPOT'];

export interface WorkloadErrors {
  family: string | null;
  compute: StrategyErrors;
  subnets: string | null;
}

export interface WorkloadForm {
  cluster: string;
  setCluster: (cluster: string) => void;
  capacityProviders: string[];
  /** The chosen cluster's default namespace for Service Connect. */
  defaultNamespace: string | null;
  compute: ComputeValues;
  changeCompute: (changes: Partial<ComputeValues>) => void;
  choice: TaskDefinitionChoice;
  setChoice: (choice: TaskDefinitionChoice) => void;
  taskDefinition: TaskDefinitionDetail | undefined;
  /** False only once the chosen task definition is known not to use awsvpc. */
  showsNetwork: boolean;
  network: NetworkValues;
  changeNetwork: (changes: Partial<NetworkValues>) => void;
  /** The errors to show: none until the first submit. */
  errors: (hasSubmitted: boolean) => WorkloadErrors;
  isValid: () => boolean;
  toInput: () => ComputeInput & { taskDefinition: string; network?: NetworkSettings };
}

/**
 * The state Create service, Run task and the scheduled task form share: the cluster (the route's
 * by default), its capacity provider strategy, the task definition from ?taskDefinition= and the
 * networking. `initial` holds what an edit form starts with.
 */
export function useWorkloadForm(
  routeCluster: string,
  initial: { choice?: TaskDefinitionChoice; network?: NetworkValues } = {},
): WorkloadForm {
  const [searchParams] = useSearchParams();
  const [cluster, setClusterState] = useState(routeCluster);
  // null follows the chosen cluster's default strategy until the user edits it
  const [editedCompute, setEditedCompute] = useState<ComputeValues | null>(null);
  const [choice, setChoice] = useState<TaskDefinitionChoice>(
    () =>
      initial.choice ?? parseTaskDefinitionParam(searchParams.get(TASK_DEFINITION_SEARCH_PARAM)),
  );
  const [network, setNetwork] = useState<NetworkValues>(initial.network ?? DEFAULT_NETWORK);
  const clusterDetail = useCluster(cluster);
  const followsLatest = choice.revision === ALWAYS_LATEST;
  const revisions = useTaskDefinitionRevisions(followsLatest ? choice.family : null);
  const latestRevision = activeRevisions(revisions.data ?? [])[0] ?? null;
  const taskDefinition = useTaskDefinition(
    choice.family,
    choice.revision === ALWAYS_LATEST ? latestRevision : choice.revision,
  );

  const compute =
    editedCompute ?? defaultCompute(clusterDetail.data?.defaultCapacityProviderStrategy ?? []);
  const capacityProviders = clusterDetail.data?.capacityProviders.length
    ? clusterDetail.data.capacityProviders
    : FARGATE_PROVIDERS;
  const showsNetwork = taskDefinition.data ? needsNetwork(taskDefinition.data.networkMode) : true;

  const setCluster = useCallback((newCluster: string) => {
    setClusterState(newCluster);
    setEditedCompute(null);
  }, []);

  const changeCompute = useCallback(
    (changes: Partial<ComputeValues>) => setEditedCompute({ ...compute, ...changes }),
    [compute],
  );

  const changeNetwork = useCallback(
    (changes: Partial<NetworkValues>) => setNetwork((current) => ({ ...current, ...changes })),
    [],
  );

  function currentErrors(): WorkloadErrors {
    return {
      family: taskDefinitionValue(choice) ? null : 'Choose a task definition family and revision.',
      compute: validateCompute(compute),
      subnets: showsNetwork ? validateNetwork(network) : null,
    };
  }

  return {
    cluster,
    setCluster,
    capacityProviders,
    defaultNamespace: clusterDetail.data?.defaultNamespace ?? null,
    compute,
    changeCompute,
    choice,
    setChoice,
    taskDefinition: taskDefinition.data,
    showsNetwork,
    network,
    changeNetwork,
    errors: (hasSubmitted) =>
      hasSubmitted ? currentErrors() : { family: null, compute: NO_ERRORS, subnets: null },
    isValid: () => {
      const errors = currentErrors();
      return errors.family === null && errors.subnets === null && !hasComputeErrors(errors.compute);
    },
    toInput: () => ({
      ...toComputeInput(compute),
      taskDefinition: taskDefinitionValue(choice) ?? '',
      network: showsNetwork ? toNetworkInput(network) : undefined,
    }),
  };
}
