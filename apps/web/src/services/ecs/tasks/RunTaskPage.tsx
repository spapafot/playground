import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { useRunTask } from '../clusters/clusters-queries';
import { RequireCluster } from '../clusters/RequireCluster';
import type { RunTaskResult } from '../clusters/clusters-types';
import { TagsSection } from '../clusters/TagsSection';
import { useWorkloadForm } from '../clusters/use-workload-form';
import {
  ClusterSelectField,
  ComputeConfiguration,
  NetworkingSection,
  TaskDefinitionFields,
} from '../clusters/WorkloadSections';
import { taskDefinitionValue } from '../clusters/workload-form-model';
import { ecsPaths } from '../ecs-paths';
import {
  DEFAULT_LAUNCH_VOLUME,
  launchVolumeName,
  toLaunchVolumeInput,
  validateVolumeSize,
  type LaunchVolumeValues,
} from '../launch-volume/launch-volume-model';
import { LaunchVolumeSection } from '../launch-volume/LaunchVolumeSection';
import {
  TaskOverridesSection,
  toContainerOverrides,
  toOverrideDrafts,
  validateOverrides,
  type ContainerOverrideDraft,
} from './TaskOverridesSection';

const WHOLE_NUMBER = /^\d+$/;
const MIN_TASKS = 1;
// RunTask starts at most 10 tasks per call
const MAX_TASKS = 10;
const MAX_GROUP_LENGTH = 255;

function validateTaskCount(count: string): string | null {
  const isInRange =
    WHOLE_NUMBER.test(count.trim()) && Number(count) >= MIN_TASKS && Number(count) <= MAX_TASKS;
  return isInRange ? null : `Enter a number from ${MIN_TASKS} to ${MAX_TASKS}.`;
}

function validateGroup(group: string): string | null {
  return group.trim().length > MAX_GROUP_LENGTH
    ? `The task group can have up to ${MAX_GROUP_LENGTH} characters.`
    : null;
}

function formatCreated(count: number): string {
  return `Created ${count} task${count === 1 ? '' : 's'}.`;
}

interface OverrideState {
  /** The "family:revision" the drafts belong to; another revision starts from empty drafts. */
  taskDefinition: string;
  drafts: ContainerOverrideDraft[];
}

/** Run task, built without a capture. */
export function RunTaskPage() {
  const { cluster = '' } = useParams();
  return (
    <RequireCluster clusterName={cluster}>
      <RunTaskForm />
    </RequireCluster>
  );
}

function RunTaskForm() {
  const { cluster: routeCluster = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const runTask = useRunTask();
  const workload = useWorkloadForm(routeCluster);
  const [count, setCount] = useState('1');
  const [group, setGroup] = useState('');
  const [overrideState, setOverrideState] = useState<OverrideState | null>(null);
  const [volume, setVolume] = useState<LaunchVolumeValues>(DEFAULT_LAUNCH_VOLUME);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const taskDefinitionKey = taskDefinitionValue(workload.choice) ?? '';
  const containerNames = (workload.taskDefinition?.containerDefinitions ?? [])
    .map((container) => container.name ?? '')
    .filter(Boolean);
  const overrideDrafts =
    overrideState?.taskDefinition === taskDefinitionKey
      ? overrideState.drafts
      : toOverrideDrafts(containerNames);

  const volumeName = launchVolumeName(workload.taskDefinition);
  const volumeSizeError = volumeName === null ? null : validateVolumeSize(volume.sizeInGiB);

  const workloadErrors = workload.errors(hasSubmitted);
  const countError = hasSubmitted ? validateTaskCount(count) : null;
  const groupError = hasSubmitted ? validateGroup(group) : null;
  const overrideErrors = hasSubmitted ? validateOverrides(overrideDrafts) : [];
  const tagErrors = hasSubmitted ? validateTags(tags) : [];

  function reportResult(cluster: string, result: RunTaskResult): void {
    if (result.tasks.length > 0) {
      notify({ type: 'success', content: formatCreated(result.tasks.length) });
    }
    for (const failure of result.failures) {
      notify({
        type: 'error',
        header: 'Failed to run task',
        content: [failure.reason, failure.detail].filter(Boolean).join(': '),
      });
    }
    if (result.tasks.length > 0) navigate(ecsPaths.cluster(cluster, 'tasks'));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (
      !workload.isValid() ||
      validateTaskCount(count) !== null ||
      validateGroup(group) !== null ||
      volumeSizeError !== null ||
      validateOverrides(overrideDrafts).some((errors) => errors.some(Boolean)) ||
      validateTags(tags).some((message) => message !== null)
    ) {
      return;
    }
    const cluster = workload.cluster;
    const containerOverrides = toContainerOverrides(overrideDrafts);
    const input = {
      ...workload.toInput(),
      count: Number(count),
      group: group.trim() || undefined,
      containerOverrides: containerOverrides.length > 0 ? containerOverrides : undefined,
      volume: volumeName === null ? undefined : toLaunchVolumeInput(volumeName, volume),
      tags: toTagMap(tags),
    };
    runTask.mutate(
      { cluster, input },
      {
        onSuccess: (result) => reportResult(cluster, result),
        onError: (error) => reportError(error, 'Failed to run task'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Run task" />}>
            Run task
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={runTask.isPending}
            onCancel={() => navigate(ecsPaths.cluster(routeCluster, 'tasks'))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Environment" />}>
                Environment
              </Header>
            }
          >
            <SpaceBetween size="l">
              <ClusterSelectField value={workload.cluster} onChange={workload.setCluster} />
              <ComputeConfiguration
                values={workload.compute}
                errors={workloadErrors.compute}
                capacityProviders={workload.capacityProviders}
                onChange={workload.changeCompute}
              />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Deployment configuration" />}>
                Deployment configuration
              </Header>
            }
          >
            <SpaceBetween size="l">
              <TaskDefinitionFields
                choice={workload.choice}
                onChange={workload.setChoice}
                familyError={workloadErrors.family}
              />
              <FormField
                label="Desired tasks"
                description="Specify the number of tasks to launch."
                constraintText={`From ${MIN_TASKS} to ${MAX_TASKS} tasks.`}
                errorText={countError ?? undefined}
              >
                <Input
                  ariaLabel="Desired tasks"
                  type="number"
                  inputMode="numeric"
                  value={count}
                  invalid={countError !== null}
                  onChange={({ detail }) => setCount(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Task group - <i>optional</i>
                  </>
                }
                description="The name of the task group to associate with the task. Without one, the group is the family of the task definition."
                errorText={groupError ?? undefined}
              >
                <Input
                  ariaLabel="Task group"
                  value={group}
                  onChange={({ detail }) => setGroup(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {workload.showsNetwork && (
            <NetworkingSection
              values={workload.network}
              onChange={workload.changeNetwork}
              subnetError={workloadErrors.subnets}
            />
          )}
          {volumeName !== null && (
            <LaunchVolumeSection
              volumeName={volumeName}
              values={volume}
              sizeError={hasSubmitted ? volumeSizeError : null}
              onChange={(changes) => setVolume((current) => ({ ...current, ...changes }))}
            />
          )}
          <TaskOverridesSection
            drafts={overrideDrafts}
            errors={overrideErrors}
            onChange={(drafts) => setOverrideState({ taskDefinition: taskDefinitionKey, drafts })}
          />
          <TagsSection
            description="Tags help you to identify and organize your tasks."
            tags={tags}
            keyErrors={tagErrors}
            onChange={setTags}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
