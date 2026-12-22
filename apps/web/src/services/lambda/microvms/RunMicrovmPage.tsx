import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { IMAGE_SEARCH_PARAM, lambdaPaths } from '../lambda-paths';
import { hasErrors } from './image-form';
import { useMicrovmImage, useMicrovmImages, useRunMicrovm } from './microvms-api';
import { NetworkField } from './NetworkField';
import {
  MAX_DURATION_SECONDS,
  newRunDraft,
  toRunInput,
  validateRun,
  type RunDraft,
  type RunErrors,
} from './run-form';

const LATEST_ACTIVE: SelectProps.Option = { value: '', label: 'Latest active version' };

interface FieldsProps {
  draft: RunDraft;
  errors: RunErrors;
  onChange: (changes: Partial<RunDraft>) => void;
}

function ImageFields({ draft, errors, onChange }: FieldsProps) {
  const images = useMicrovmImages();
  const image = useMicrovmImage(draft.imageName);
  const imageOptions = (images.data ?? [])
    .filter((item) => item.latestActiveVersion)
    .map((item) => ({ value: item.name, label: item.name }));
  const versionOptions: SelectProps.Option[] = [
    LATEST_ACTIVE,
    ...(draft.imageName ? (image.data?.versions ?? []) : [])
      .filter((version) => version.status === 'ACTIVE' && version.state === 'SUCCESSFUL')
      .map((version) => ({
        value: version.version,
        label: `Version ${version.version}`,
        description: version.description ?? undefined,
      })),
  ];
  return (
    <SpaceBetween size="l">
      <FormField label="Image" errorText={errors.imageName}>
        <Select
          ariaLabel="Image"
          placeholder="Choose an image"
          statusType={images.isPending ? 'loading' : 'finished'}
          empty="No image has an active version."
          selectedOption={imageOptions.find((option) => option.value === draft.imageName) ?? null}
          options={imageOptions}
          invalid={errors.imageName !== undefined}
          onChange={({ detail }) =>
            onChange({ imageName: detail.selectedOption.value ?? '', imageVersion: '' })
          }
        />
      </FormField>
      <FormField label="Image version">
        <Select
          ariaLabel="Image version"
          disabled={!draft.imageName}
          selectedOption={
            versionOptions.find((option) => option.value === draft.imageVersion) ?? LATEST_ACTIVE
          }
          options={versionOptions}
          onChange={({ detail }) => onChange({ imageVersion: detail.selectedOption.value ?? '' })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function SettingsFields({ draft, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={draft.usesRole}
        description="The MicroVM's code gets the role's permissions."
        onChange={({ detail }) => onChange({ usesRole: detail.checked })}
      >
        Use an execution role
      </Checkbox>
      {draft.usesRole && (
        <ExecutionRolePicker
          roleArn={draft.roleArn}
          onChange={(roleArn) => onChange({ roleArn })}
          errorText={errors.roleArn}
        />
      )}
      <FormField
        label="Maximum duration - optional"
        description={`Seconds until the MicroVM is terminated, up to ${MAX_DURATION_SECONDS} (8 hours, the default).`}
        errorText={errors.maximumDurationInSeconds}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={draft.maximumDurationInSeconds}
          ariaLabel="Maximum duration"
          onChange={({ detail }) => onChange({ maximumDurationInSeconds: detail.value })}
        />
      </FormField>
      <Checkbox
        checked={draft.shellAccess}
        description="Allows shell tokens, which run commands in the MicroVM."
        onChange={({ detail }) => onChange({ shellAccess: detail.checked })}
      >
        Shell access
      </Checkbox>
      <NetworkField
        value={draft.networkConnectorArn}
        description="A MicroVM reaches the internet unless you choose a VPC egress network connector. It does not take its image's choice."
        onChange={(networkConnectorArn) => onChange({ networkConnectorArn })}
      />
    </SpaceBetween>
  );
}

function IdleFields({ draft, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={draft.suspendsWhenIdle}
        description="Suspends the MicroVM when it has no requests for a while, and terminates it after a time suspended."
        onChange={({ detail }) => onChange({ suspendsWhenIdle: detail.checked })}
      >
        Suspend when idle
      </Checkbox>
      {draft.suspendsWhenIdle && (
        <SpaceBetween size="l">
          <FormField
            label="Idle time before suspending (seconds)"
            errorText={errors.maxIdleDurationSeconds}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={draft.maxIdleDurationSeconds}
              ariaLabel="Idle time before suspending"
              onChange={({ detail }) => onChange({ maxIdleDurationSeconds: detail.value })}
            />
          </FormField>
          <FormField
            label="Suspended time before terminating (seconds)"
            errorText={errors.suspendedDurationSeconds}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={draft.suspendedDurationSeconds}
              ariaLabel="Suspended time before terminating"
              onChange={({ detail }) => onChange({ suspendedDurationSeconds: detail.value })}
            />
          </FormField>
          <Checkbox
            checked={draft.autoResumeEnabled}
            onChange={({ detail }) => onChange({ autoResumeEnabled: detail.checked })}
          >
            Resume automatically on a request
          </Checkbox>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

export function RunMicrovmPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const runMicrovm = useRunMicrovm();
  const [draft, setDraft] = useState(() => newRunDraft(searchParams.get(IMAGE_SEARCH_PARAM) ?? ''));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateRun(draft);
  const shownErrors = isSubmitted ? errors : {};
  const change = (changes: Partial<RunDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    runMicrovm.mutate(toRunInput(draft), {
      onSuccess: ({ microvm }) => {
        notify({ type: 'success', content: `The MicroVM ${microvm.id} is starting.` });
        navigate(lambdaPaths.microvm(microvm.id));
      },
      onError: (error) => reportError(error, 'Failed to run the MicroVM'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" description="Start a MicroVM from a version of an image.">
            Run MicroVM
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Run MicroVM"
            isSubmitting={runMicrovm.isPending}
            onCancel={() => navigate(lambdaPaths.microvms)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Image</Header>}>
            <ImageFields draft={draft} errors={shownErrors} onChange={change} />
          </Container>
          <Container header={<Header variant="h2">Settings</Header>}>
            <SettingsFields draft={draft} errors={shownErrors} onChange={change} />
          </Container>
          <Container header={<Header variant="h2">Idle policy</Header>}>
            <IdleFields draft={draft} errors={shownErrors} onChange={change} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
