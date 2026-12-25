import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { COMPOSITE_ALARM_ACTION_KINDS } from '../actions/alarm-actions-model';
import { AlarmActionsEditor } from '../actions/AlarmActionsEditor';
import {
  alarmsQueryKeys,
  useAlarms,
  useCreateCompositeAlarm,
  useUpdateCompositeAlarm,
} from '../alarms-queries';
import type { AlarmSummary } from '../alarms-types';
import { COMPOSITE_ALARM_SEARCH_PARAM } from '../alarm-paths';
import {
  compositeValuesFromAlarm,
  createCompositeValues,
  describeCompositeAlarm,
  hasCompositeErrors,
  MAX_SUPPRESSOR_PERIOD_SECONDS,
  reapplyCompositeEdits,
  toCompositeEdit,
  toCreateCompositeInput,
  validateCompositeAlarm,
} from './composite-alarm-model';
import { RuleEditor } from './RuleEditor';

const HTTP_CONFLICT = 409;
const NO_SUPPRESSOR = '';
const SUPPRESSOR_PERIOD_CONSTRAINT = `0 to ${MAX_SUPPRESSOR_PERIOD_SECONDS.toLocaleString('en-US')} seconds.`;

interface CompositeAlarmFormProps {
  /** The composite alarm to edit; without one the form creates a composite alarm. */
  alarm?: AlarmSummary;
}

/**
 * Create composite alarm and its edit (built without a capture): the rule, actions, actions
 * suppressor, name, description and tags on one page.
 */
export function CompositeAlarmForm({ alarm }: CompositeAlarmFormProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const alarms = useAlarms();
  const createComposite = useCreateCompositeAlarm();
  const updateComposite = useUpdateCompositeAlarm(alarm?.name ?? '');
  const isEdit = alarm !== undefined;
  const { state, values, opened, change, hasChanged, replaced, reloadAfter } = useEditForm(
    alarmsQueryKeys.alarm(alarm?.name ?? ''),
    alarm,
    (current) =>
      current
        ? compositeValuesFromAlarm(current)
        : createCompositeValues(searchParams.getAll(COMPOSITE_ALARM_SEARCH_PARAM)),
    { reapply: reapplyCompositeEdits, describe: describeCompositeAlarm },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refusedNames, setRefusedNames] = useState<ReadonlySet<string>>(new Set());
  const otherAlarmNames = useMemo(
    () =>
      (alarms.data ?? []).map((existing) => existing.name).filter((name) => name !== alarm?.name),
    [alarms.data, alarm?.name],
  );
  const takenNames = useMemo(
    () => (isEdit ? new Set<string>() : new Set([...otherAlarmNames, ...refusedNames])),
    [isEdit, otherAlarmNames, refusedNames],
  );
  const errors = hasSubmitted ? validateCompositeAlarm(values, { takenNames }) : {};
  const exitPath = alarm ? cloudwatchPaths.alarm(alarm.name) : cloudwatchPaths.alarms;
  const suppressorOptions: SelectProps.Option[] = [
    { value: NO_SUPPRESSOR, label: 'No actions suppressor' },
    ...otherAlarmNames.map((name) => ({ value: name, label: name })),
  ];

  const hasSuppressor = values.actionsSuppressor !== NO_SUPPRESSOR;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCompositeErrors(validateCompositeAlarm(values, { takenNames }))) return;
    if (alarm) {
      const edit = toCompositeEdit(values, opened, state ?? alarm);
      if (isSameValue(edit.settings, edit.loaded)) {
        navigate(exitPath);
        return;
      }
      updateComposite.mutate(edit, {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated alarm ${alarm.name}.` });
          navigate(cloudwatchPaths.alarm(alarm.name));
        },
        onError: (error) => {
          if (reloadAfter(error)) return;
          reportError(error, `Failed to update alarm ${alarm.name}`);
        },
      });
      return;
    }
    const input = toCreateCompositeInput(values);
    createComposite.mutate(input, {
      onSuccess: (created) => {
        notify({ type: 'success', content: `Successfully created alarm ${created.name}.` });
        navigate(cloudwatchPaths.alarm(created.name));
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          setRefusedNames((current) => new Set([...current, input.name]));
          return;
        }
        reportError(error, `Failed to create alarm ${input.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">{isEdit ? `Edit ${alarm.name}` : 'Create composite alarm'}</Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Update composite alarm' : 'Create composite alarm'}
            isSubmitting={createComposite.isPending || updateComposite.isPending}
            onCancel={() => navigate(exitPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <RuleEditor
            values={values}
            errors={errors}
            alarmNames={otherAlarmNames}
            alarmsLoading={alarms.isPending}
            onChange={change}
          />
          <AlarmActionsEditor
            drafts={values.actions}
            kinds={COMPOSITE_ALARM_ACTION_KINDS}
            errors={errors.actions ?? []}
            watchesInstance={false}
            keptActions={values.keptActions}
            onChange={(actions) => change({ actions })}
          />
          <Container
            header={
              <Header
                variant="h2"
                description="Hold back this alarm's actions while another alarm is in ALARM, for example during a deployment."
              >
                Actions suppressor - <i>optional</i>
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Suppressor alarm">
                <Select
                  selectedOption={
                    suppressorOptions.find((option) => option.value === values.actionsSuppressor) ??
                    null
                  }
                  options={suppressorOptions}
                  filteringType="auto"
                  ariaLabel="Suppressor alarm"
                  statusType={alarms.isPending ? 'loading' : 'finished'}
                  loadingText="Loading alarms"
                  onChange={({ detail }) =>
                    change({ actionsSuppressor: detail.selectedOption.value ?? NO_SUPPRESSOR })
                  }
                />
              </FormField>
              {/* Separate children, so SpaceBetween spaces them (a fragment is one child) */}
              {hasSuppressor && (
                <FormField
                  label="Wait period (seconds)"
                  description="How long the suppressor alarm can take to go into ALARM after this alarm does, before the actions run."
                  constraintText={SUPPRESSOR_PERIOD_CONSTRAINT}
                  errorText={errors.waitPeriod}
                >
                  <Input
                    value={values.waitPeriodText}
                    type="number"
                    inputMode="numeric"
                    ariaLabel="Wait period"
                    onChange={({ detail }) => change({ waitPeriodText: detail.value })}
                  />
                </FormField>
              )}
              {hasSuppressor && (
                <FormField
                  label="Extension period (seconds)"
                  description="How long the actions stay suppressed after the suppressor alarm leaves ALARM."
                  constraintText={SUPPRESSOR_PERIOD_CONSTRAINT}
                  errorText={errors.extensionPeriod}
                >
                  <Input
                    value={values.extensionPeriodText}
                    type="number"
                    inputMode="numeric"
                    ariaLabel="Extension period"
                    onChange={({ detail }) => change({ extensionPeriodText: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Name and description</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Alarm name"
                constraintText={
                  isEdit
                    ? 'The name of an alarm cannot be changed.'
                    : 'Up to 255 characters. The name cannot be changed later.'
                }
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  ariaLabel="Alarm name"
                  disabled={isEdit}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Alarm description - <i>optional</i>
                  </>
                }
                constraintText="Up to 1024 characters."
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Alarm description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {!isEdit && (
            <Container
              header={
                <Header variant="h2">
                  Tags - <i>optional</i>
                </Header>
              }
            >
              <TagsEditor
                tags={values.tags}
                keyErrors={errors.tags ?? []}
                empty="No tags are associated with this alarm."
                onChange={(tags) => change({ tags })}
              />
            </Container>
          )}
          {hasChanged && <ChangedFieldsAlert setting="The alarm" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateCompositeAlarmPage() {
  return <CompositeAlarmForm />;
}
