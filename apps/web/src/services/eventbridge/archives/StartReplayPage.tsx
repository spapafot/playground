import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DateTimeField } from '../../../components/DateTimeField';
import { FormActions } from '../../../components/FormActions';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { OptionalLabel } from '../components/OptionalLabel';
import { isConflict, type RejectedName, rejectedNameError } from '../components/rejected-name';
import { ARCHIVE_QUERY_PARAMETER, eventbridgePaths } from '../eventbridge-paths';
import { useRules } from '../eventbridge-queries';
import { useArchives, useStartReplay } from './archives-queries';
import {
  buildStartReplayInput,
  createReplayFormValues,
  hasReplayFormErrors,
  REPLAY_NAME_CONSTRAINT,
  type ReplayFormErrors,
  type ReplayFormValues,
  validateReplayForm,
} from './replay-form-model';

const NO_ERRORS: ReplayFormErrors = {};
const DESCRIPTION_ROWS = 3;

/** Built without a capture. */
export function StartReplayPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const archives = useArchives();
  const startReplay = useStartReplay();
  const [values, setValues] = useState(() =>
    createReplayFormValues(searchParams.get(ARCHIVE_QUERY_PARAMETER) ?? '', new Date()),
  );
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);
  const errors = hasSubmitted ? validateReplayForm(values) : NO_ERRORS;
  const nameError = errors.name ?? rejectedNameError(rejectedName, values.name);
  const archive = archives.data?.find(({ name }) => name === values.archiveName);
  const eventBusName = archive?.eventBusName ?? '';
  const rules = useRules(eventBusName, { enabled: eventBusName !== '' });
  // The rule that fills the archive ignores replayed events, so it is no choice
  const ruleOptions = (rules.data ?? [])
    .filter((rule) => rule.managedBy === null)
    .map(({ arn, name }) => ({ value: arn, label: name }));

  function change(changes: Partial<ReplayFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasReplayFormErrors(validateReplayForm(values))) return;
    if (rejectedNameError(rejectedName, values.name)) return;
    const input = buildStartReplayInput(values);
    startReplay.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Replay ${input.name} was started.` });
        navigate(eventbridgePaths.replay(input.name));
      },
      onError: (error) => {
        if (isConflict(error)) {
          setRejectedName({ name: input.name, message: error.message });
          return;
        }
        reportError(error, 'Failed to start replay');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Start new replay</Header>}
        actions={
          <FormActions
            submitLabel="Start replay"
            isSubmitting={startReplay.isPending}
            onCancel={() => navigate(eventbridgePaths.replays)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Replay details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Name" constraintText={REPLAY_NAME_CONSTRAINT} errorText={nameError}>
                <Input
                  value={values.name}
                  placeholder="Enter replay name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={<OptionalLabel>Description</OptionalLabel>}
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  rows={DESCRIPTION_ROWS}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField label="Source archive" errorText={errors.archiveName}>
                <Select
                  selectedOption={
                    values.archiveName
                      ? { value: values.archiveName, label: values.archiveName }
                      : null
                  }
                  options={(archives.data ?? []).map(({ name }) => ({ value: name, label: name }))}
                  statusType={archives.isPending ? 'loading' : 'finished'}
                  loadingText="Loading archives"
                  placeholder="Choose an archive"
                  onChange={({ detail }) =>
                    change({ archiveName: detail.selectedOption.value ?? '', ruleArns: [] })
                  }
                />
              </FormField>
              <DateTimeField
                label="Replay start time"
                description="The events sent from this time on are replayed."
                constraintText="In UTC."
                value={values.eventsFrom}
                errorText={errors.eventsFrom}
                onChange={(eventsFrom) => change({ eventsFrom })}
              />
              <DateTimeField
                label="End time"
                constraintText="In UTC."
                value={values.eventsUntil}
                errorText={errors.eventsUntil}
                onChange={(eventsUntil) => change({ eventsUntil })}
              />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The events go back to the event bus they were archived from."
              >
                Destination
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Event bus">{eventBusName || EMPTY_VALUE}</FormField>
              <FormField label="Rules" errorText={errors.ruleArns}>
                <SpaceBetween size="xs">
                  <RadioGroup
                    value={values.sendsToAllRules ? 'all' : 'some'}
                    items={[
                      { value: 'all', label: 'All rules' },
                      { value: 'some', label: 'Specify rules' },
                    ]}
                    onChange={({ detail }) => change({ sendsToAllRules: detail.value === 'all' })}
                  />
                  {!values.sendsToAllRules && (
                    <Multiselect
                      ariaLabel="Rules that receive the events"
                      selectedOptions={ruleOptions.filter(({ value }) =>
                        values.ruleArns.includes(value),
                      )}
                      options={ruleOptions}
                      statusType={rules.isFetching ? 'loading' : 'finished'}
                      loadingText="Loading rules"
                      empty="This event bus has no rules."
                      placeholder="Choose rules"
                      onChange={({ detail }) =>
                        change({
                          ruleArns: detail.selectedOptions.map(({ value }) => value ?? ''),
                        })
                      }
                    />
                  )}
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
