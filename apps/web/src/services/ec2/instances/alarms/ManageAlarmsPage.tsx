import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../../components/RouterLink';
import { useNotifications } from '../../../../shell/notifications';
import { alarmPaths } from '../../../cloudwatch/alarms/alarm-paths';
import { useAlarms, useSnsTopics } from '../../../cloudwatch/alarms/alarms-queries';
import type { AlarmSummary } from '../../../cloudwatch/alarms/alarms-types';
import { parseThreshold } from '../../../cloudwatch/alarms/create-alarm/create-alarm-model';
import { lookupStatusProps } from '../../components/network-select-status';
import { ec2Paths, MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS } from '../../ec2-paths';
import { useInstance } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { AddToDashboardModal, type DashboardGraph } from './AddToDashboardModal';
import { ActionSection, NotificationSection, ThresholdSection } from './AlarmFormSections';
import {
  alarmNameOf,
  canEditHere,
  hasErrors,
  INSTANCE_METRIC_OPTIONS,
  isInstanceAlarm,
  metricUnit,
  NEW_TOPIC,
  newInstanceAlarm,
  sampledMetric,
  suggestedAlarmName,
  toInstanceAlarmSettings,
  validateInstanceAlarm,
  valuesOfAlarm,
  type InstanceAlarmErrors,
  type InstanceAlarmValues,
} from './instance-alarm-model';
import { useSaveInstanceAlarm } from './instance-alarms-queries';
import { SampleMetricData } from './SampleMetricData';

type Mode = 'create' | 'edit';

const PAGE_HEADER = (
  <Header
    variant="h1"
    info={<InfoLink topic="Manage CloudWatch alarms" />}
    description="Create or edit an alarm that watches a CloudWatch metric of the instance."
  >
    Manage CloudWatch alarms
  </Header>
);

function graphOf(instanceId: string, values: InstanceAlarmValues): DashboardGraph {
  const label =
    INSTANCE_METRIC_OPTIONS.find((option) => option.value === values.metricName)?.label ??
    values.metricName;
  return { title: `${label} (${instanceId})`, metric: sampledMetric(instanceId, values) };
}

function ManageAlarmsForm({
  instance,
  initialMetric,
  initialAlarmName,
}: {
  instance: InstanceDetail;
  initialMetric: string | null;
  initialAlarmName: string | null;
}) {
  const { instanceId } = instance;
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const { notify } = useNotifications();
  const alarms = useAlarms();
  const topics = useSnsTopics();
  const save = useSaveInstanceAlarm();
  const instanceAlarms = useMemo(
    () => (alarms.data ?? []).filter((alarm) => isInstanceAlarm(alarm, instanceId)),
    [alarms.data, instanceId],
  );
  const linkedAlarm = instanceAlarms.find((alarm) => alarm.name === initialAlarmName) ?? null;
  const [mode, setMode] = useState<Mode>(initialAlarmName ? 'edit' : 'create');
  const [chosenAlarm, setChosenAlarm] = useState<AlarmSummary | null>(null);
  const [changes, setChanges] = useState<Partial<InstanceAlarmValues>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [graphToAdd, setGraphToAdd] = useState<DashboardGraph | null>(null);

  const edited = mode === 'edit' ? (chosenAlarm ?? linkedAlarm) : null;
  const isEditedInCloudWatch = edited !== null && !canEditHere(edited);
  const base = useMemo(
    () => (edited ? valuesOfAlarm(edited) : newInstanceAlarm(initialMetric)),
    [edited, initialMetric],
  );
  const values = { ...base, ...changes };
  const errors = validateInstanceAlarm(values, {
    instanceId,
    edited,
    topicArns: (topics.data ?? []).map((topic) => topic.arn),
    takenNames: new Set((alarms.data ?? []).map((alarm) => alarm.name)),
  });
  const shownErrors: InstanceAlarmErrors = isSubmitted ? errors : {};
  const showsForm = mode === 'create' || (edited !== null && !isEditedInCloudWatch);
  const backPath = ec2Paths.instance(instanceId);

  function start(nextMode: Mode, alarm: AlarmSummary | null): void {
    setMode(nextMode);
    setChosenAlarm(alarm);
    setChanges({});
    setIsSubmitted(false);
    save.reset();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!showsForm || hasErrors(errors)) return;
    const name = edited?.name ?? alarmNameOf(instanceId, values);
    save.mutate(
      {
        name,
        settings: toInstanceAlarmSettings(instanceId, values, edited),
        // An alarm that changed while the page was open keeps those changes
        loaded: edited ? toInstanceAlarmSettings(instanceId, base, edited) : null,
        newTopicName:
          values.notifies && values.topicArn === NEW_TOPIC ? values.newTopicName.trim() : null,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully ${edited ? 'updated' : 'created'} alarm ${name} for ${instanceId}`,
          });
          navigate(backPath);
        },
      },
    );
  }

  const section = {
    values,
    errors: shownErrors,
    onChange: (next: Partial<InstanceAlarmValues>) =>
      setChanges((current) => ({ ...current, ...next })),
  };

  return (
    <>
      <form onSubmit={submit}>
        <Form
          header={PAGE_HEADER}
          errorText={save.error?.message}
          actions={
            <FormActions
              submitLabel={mode === 'edit' ? 'Update' : 'Create'}
              isSubmitting={save.isPending}
              // Until the lists load, a taken alarm or topic name can't be told from a free one
              isSubmitDisabled={!showsForm || alarms.isPending || topics.isPending}
              onCancel={() => navigate(backPath)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container
              header={
                <Header
                  variant="h2"
                  description={`Create a new alarm for ${instanceId}, or edit an existing one.`}
                >
                  Add or edit alarm
                </Header>
              }
            >
              <SpaceBetween size="l">
                <Tiles
                  ariaLabel="Add or edit alarm"
                  value={mode}
                  items={[
                    {
                      value: 'create',
                      label: 'Create an alarm',
                      description: `Create a new alarm for ${instanceId}.`,
                    },
                    {
                      value: 'edit',
                      label: 'Edit an alarm',
                      description: `Edit an existing alarm for ${instanceId}.`,
                    },
                  ]}
                  onChange={({ detail }) => start(detail.value as Mode, null)}
                />
                {mode === 'edit' && (
                  <FormField label="Search for alarm">
                    <Select
                      selectedOption={edited ? { value: edited.name, label: edited.name } : null}
                      options={instanceAlarms.map((alarm) => ({
                        value: alarm.name,
                        label: alarm.name,
                      }))}
                      placeholder="Select an alarm"
                      filteringType="auto"
                      empty="Instance has no associated alarms"
                      {...lookupStatusProps(alarms, 'Loading alarms')}
                      onChange={({ detail }) =>
                        start(
                          'edit',
                          instanceAlarms.find(
                            (alarm) => alarm.name === detail.selectedOption.value,
                          ) ?? null,
                        )
                      }
                    />
                  </FormField>
                )}
                {isEditedInCloudWatch && (
                  <Alert
                    type="info"
                    header="Edit this alarm in CloudWatch"
                    action={
                      <Button
                        formAction="none"
                        href={alarmPaths.editAlarm(edited.name)}
                        onFollow={followLink}
                      >
                        Edit in CloudWatch
                      </Button>
                    }
                  >
                    This alarm uses settings that this page does not have, such as metric math, an
                    anomaly detection band, a percentile or another metric.
                  </Alert>
                )}
              </SpaceBetween>
            </Container>
            {showsForm && <NotificationSection {...section} />}
            {showsForm && <ActionSection {...section} />}
            {showsForm && (
              <ThresholdSection
                {...section}
                name={values.name ?? suggestedAlarmName(instanceId, values)}
                isNew={edited === null}
              />
            )}
            {showsForm && (
              <SampleMetricData
                metric={sampledMetric(instanceId, values)}
                unit={metricUnit(values.metricName)}
                threshold={parseThreshold(values.thresholdText)}
                onAddToDashboard={() => setGraphToAdd(graphOf(instanceId, values))}
              />
            )}
          </SpaceBetween>
        </Form>
      </form>
      {graphToAdd && (
        <AddToDashboardModal graphs={[graphToAdd]} onDismiss={() => setGraphToAdd(null)} />
      )}
    </>
  );
}

/** "Manage CloudWatch alarms" of one instance (built without a capture). */
export function ManageAlarmsPage() {
  const { instanceId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const instance = useInstance(instanceId);

  if (isNotFound(instance.error)) {
    return (
      <NotFoundState
        title="Instance not found"
        message={`The instance ${instanceId} does not exist.`}
        backHref={ec2Paths.instances}
        backText="Go to Instances"
      />
    );
  }
  if (instance.error) {
    return (
      <ResourceErrorAlert
        error={instance.error}
        resourceLabel="the instance"
        onRetry={() => void instance.refetch()}
      />
    );
  }
  if (!instance.data) return <LoadingState text="Loading instance" />;
  return (
    <ManageAlarmsForm
      key={searchParams.toString()}
      instance={instance.data}
      initialMetric={searchParams.get(MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS.metric)}
      initialAlarmName={searchParams.get(MANAGE_INSTANCE_ALARMS_SEARCH_PARAMS.alarm)}
    />
  );
}
