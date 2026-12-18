import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { FunctionPageState } from '../components/FunctionPageState';
import { roleNameFromArn, supportsSnapStart } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import { useFunction, useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, UpdateConfigurationInput } from '../lambda-types';
import './configuration.css';

const MIN_MEMORY_MB = 128;
const MAX_MEMORY_MB = 10240;
const MIN_STORAGE_MB = 512;
const MAX_STORAGE_MB = 10240;
const SECONDS_PER_MINUTE = 60;
const MAX_TIMEOUT_SECONDS = 900;
const MAX_DESCRIPTION_LENGTH = 256;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

interface BasicSettings {
  description: string;
  memory: string;
  storage: string;
  timeoutMinutes: string;
  timeoutSeconds: string;
  role: string;
  snapStart: string;
}

const SNAPSTART_OFF = 'None';
const SNAPSTART_ON = 'PublishedVersions';

type SettingsErrors = Partial<Record<keyof BasicSettings | 'timeout', string>>;

function wholeNumber(text: string): number | null {
  return WHOLE_NUMBER_PATTERN.test(text.trim()) ? Number(text.trim()) : null;
}

function inRange(value: number | null, min: number, max: number): value is number {
  return value !== null && value >= min && value <= max;
}

export function timeoutInSeconds(minutes: string, seconds: string): number | null {
  const wholeMinutes = minutes.trim() === '' ? 0 : wholeNumber(minutes);
  const wholeSeconds = seconds.trim() === '' ? 0 : wholeNumber(seconds);
  if (wholeMinutes === null || wholeSeconds === null) return null;
  return wholeMinutes * SECONDS_PER_MINUTE + wholeSeconds;
}

function validate(settings: BasicSettings): SettingsErrors {
  const errors: SettingsErrors = {};
  if (settings.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }
  if (!inRange(wholeNumber(settings.memory), MIN_MEMORY_MB, MAX_MEMORY_MB)) {
    errors.memory = 'Set memory to between 128 MB and 10 GB';
  }
  if (!inRange(wholeNumber(settings.storage), MIN_STORAGE_MB, MAX_STORAGE_MB)) {
    errors.storage = 'Set ephemeral storage (/tmp) to between 512 MB and 10 GB.';
  }
  const timeout = timeoutInSeconds(settings.timeoutMinutes, settings.timeoutSeconds);
  if (!inRange(timeout, 1, MAX_TIMEOUT_SECONDS)) {
    errors.timeout = 'Timeout must be between 1 second and 15 minutes.';
  }
  if (!settings.role) errors.role = 'Choose a role.';
  return errors;
}

function changedFields(detail: FunctionDetail, settings: BasicSettings): UpdateConfigurationInput {
  const memorySize = Number(settings.memory);
  const ephemeralStorageSize = Number(settings.storage);
  const timeout = timeoutInSeconds(settings.timeoutMinutes, settings.timeoutSeconds) ?? 0;
  return {
    description: settings.description === detail.description ? undefined : settings.description,
    memorySize: memorySize === detail.memorySize ? undefined : memorySize,
    ephemeralStorageSize:
      ephemeralStorageSize === detail.ephemeralStorageSize ? undefined : ephemeralStorageSize,
    timeout: timeout === detail.timeout ? undefined : timeout,
    role: settings.role === detail.role ? undefined : settings.role,
    snapStart:
      settings.snapStart === (detail.snapStart ?? SNAPSTART_OFF)
        ? undefined
        : settings.snapStart === SNAPSTART_ON
          ? SNAPSTART_ON
          : SNAPSTART_OFF,
  };
}

function BasicSettingsForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConfiguration = useUpdateConfiguration(functionName);
  const [settings, setSettings] = useState<BasicSettings>({
    description: functionDetail.description,
    memory: String(functionDetail.memorySize),
    storage: String(functionDetail.ephemeralStorageSize),
    timeoutMinutes: String(Math.floor(functionDetail.timeout / SECONDS_PER_MINUTE)),
    timeoutSeconds: String(functionDetail.timeout % SECONDS_PER_MINUTE),
    role: functionDetail.role,
    snapStart: functionDetail.snapStart ?? SNAPSTART_OFF,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validate(settings) : {};
  const backPath = lambdaPaths.function(functionName, 'configure', 'general');
  const update = (key: keyof BasicSettings) => (value: string) =>
    setSettings((current) => ({ ...current, [key]: value }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.keys(validate(settings)).length > 0) return;
    updateConfiguration.mutate(changedFields(functionDetail, settings), {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated the function ${functionName}.` });
        navigate(backPath);
      },
      onError: (error) => reportError(error, `Failed to update the function ${functionName}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit basic settings</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateConfiguration.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Basic settings" />}>
              Basic settings
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FormField
              label={
                <span>
                  Description - <i>optional</i>
                </span>
              }
              errorText={errors.description}
            >
              <Input
                value={settings.description}
                ariaLabel="Description"
                onChange={({ detail }) => update('description')(detail.value)}
              />
            </FormField>
            <FormField
              label="Memory"
              info={<InfoLink topic="Memory" />}
              description="Your function is allocated CPU proportional to the memory configured."
              constraintText={errors.memory ? undefined : 'Set memory to between 128 MB and 10 GB'}
              errorText={errors.memory}
            >
              <div className="lambda-unit-input">
                <Input
                  type="number"
                  value={settings.memory}
                  ariaLabel="Memory"
                  onChange={({ detail }) => update('memory')(detail.value)}
                />
                <span>MB</span>
              </div>
            </FormField>
            <FormField
              label="Ephemeral storage"
              info={<InfoLink topic="Ephemeral storage" />}
              description="You can configure up to 10 GB of ephemeral storage (/tmp) for your function."
              constraintText={
                errors.storage
                  ? undefined
                  : 'Set ephemeral storage (/tmp) to between 512 MB and 10 GB.'
              }
              errorText={errors.storage}
            >
              <div className="lambda-unit-input">
                <Input
                  type="number"
                  value={settings.storage}
                  ariaLabel="Ephemeral storage"
                  onChange={({ detail }) => update('storage')(detail.value)}
                />
                <span>MB</span>
              </div>
            </FormField>
            <FormField label="Timeout" errorText={errors.timeout}>
              <div className="lambda-timeout-inputs">
                <div className="lambda-unit-input">
                  <Input
                    type="number"
                    value={settings.timeoutMinutes}
                    ariaLabel="Timeout minutes"
                    onChange={({ detail }) => update('timeoutMinutes')(detail.value)}
                  />
                  <span>min</span>
                </div>
                <div className="lambda-unit-input">
                  <Input
                    type="number"
                    value={settings.timeoutSeconds}
                    ariaLabel="Timeout seconds"
                    onChange={({ detail }) => update('timeoutSeconds')(detail.value)}
                  />
                  <span>sec</span>
                </div>
              </div>
            </FormField>
            {supportsSnapStart(functionDetail.runtime) && (
              <FormField
                label="SnapStart"
                info={<InfoLink topic="SnapStart" />}
                description="Reduce startup time by having Lambda cache a snapshot of your function after the function has initialized."
                constraintText="Lambda caches a snapshot when you publish a version. The unpublished version ($LATEST) starts as before."
              >
                <RadioGroup
                  ariaLabel="SnapStart"
                  value={settings.snapStart}
                  onChange={({ detail }) => update('snapStart')(detail.value)}
                  items={[
                    { value: SNAPSTART_OFF, label: 'None' },
                    { value: SNAPSTART_ON, label: 'Published versions' },
                  ]}
                />
              </FormField>
            )}
            <SpaceBetween size="xs">
              <ExecutionRolePicker
                roleArn={settings.role}
                onChange={update('role')}
                errorText={errors.role}
              />
              {settings.role !== '' && (
                <Box>
                  <RouterLink href={externalPaths.iamRole(roleNameFromArn(settings.role))}>
                    View role details in IAM
                  </RouterLink>
                </Box>
              )}
            </SpaceBetween>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export function EditBasicSettingsPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <BasicSettingsForm functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
