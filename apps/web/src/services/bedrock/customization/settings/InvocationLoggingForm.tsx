import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, type ReactNode, useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { useLoadedState } from '../../../../api/use-loaded-state';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { RouterLink } from '../../../../components/RouterLink';
import {
  RoleLeftBehindError,
  saveWithServiceRole,
} from '../../../../components/save-with-service-role';
import { suggestRoleName } from '../../../../components/service-role';
import { useNotifications } from '../../../../shell/notifications';
import { bedrockPaths } from '../../bedrock-paths';
import { BEDROCK_SERVICE_ID } from '../../components/bedrock-service-ids';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import {
  customizationKeys,
  useDeleteInvocationLogging,
  useLogGroups,
  useSaveInvocationLogging,
} from '../customization-queries';
import type { InvocationLogging, InvocationLoggingDataTypes } from '../customization-types';
import { ChangedLoggingAlert } from './ChangedLoggingAlert';
import {
  hasLoggingFormErrors,
  type InvocationLoggingFormValues,
  isSameForm,
  LOGGING_ROLE_NAME_PREFIX,
  type LoggingDestination,
  toFormValues,
  toInvocationLogging,
  usesCloudWatch,
  usesS3,
  validateLoggingForm,
} from './invocation-logging-form';

// Linked by path only, so this area does not import the CloudWatch service
const CREATE_LOG_GROUP_PATH = '/cloudwatch/log-groups/create';

const DATA_TYPES: { key: keyof InvocationLoggingDataTypes; label: string }[] = [
  { key: 'text', label: 'Text' },
  { key: 'image', label: 'Image' },
  { key: 'embedding', label: 'Embedding' },
  { key: 'video', label: 'Video' },
];

function optionalLabel(text: string): ReactNode {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

function LogGroupSelect({
  value,
  onChange,
  errorText,
}: {
  value: string | null;
  onChange: (logGroupName: string) => void;
  errorText: string | null;
}) {
  const { data: logGroups, isPending, error } = useLogGroups(true);
  return (
    <FormField
      label="Log group name"
      description={
        <>
          The log group must exist.{' '}
          <RouterLink href={CREATE_LOG_GROUP_PATH}>Create a log group</RouterLink> in CloudWatch
          Logs.
        </>
      }
      errorText={errorText ?? undefined}
    >
      <Select
        selectedOption={value ? { value, label: value } : null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        options={(logGroups ?? []).map((logGroup) => ({
          value: logGroup.name,
          label: logGroup.name,
        }))}
        placeholder="Choose a log group"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading log groups"
        errorText="The log groups could not be loaded."
        empty="No log groups"
        filteringType="auto"
        invalid={Boolean(errorText)}
      />
    </FormField>
  );
}

interface InvocationLoggingFormProps {
  /** The saved configuration; null while logging is off. */
  config: InvocationLogging | null;
  onSaved: () => void;
}

/**
 * The capture shows the toggle off; the fields behind it are built from the console's
 * documented options. Mount it again (key) after a save.
 */
export function InvocationLoggingForm({ config, onSaved }: InvocationLoggingFormProps) {
  const { notify } = useNotifications();
  const loadedLogging = useLoadedState(customizationKeys.invocationLogging, config);
  const [saveError, setSaveError] = useState<string>();
  const saveLogging = useSaveInvocationLogging();
  const deleteLogging = useDeleteInvocationLogging();
  const [defaultRoleName] = useState(() => suggestRoleName(LOGGING_ROLE_NAME_PREFIX));
  const [savedValues] = useState(() => toFormValues(config, defaultRoleName));
  const [values, setValues] = useState<InvocationLoggingFormValues>(savedValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const errors = validateLoggingForm(values, savedValues);
  const shownErrors = hasSubmitted ? errors : null;
  const isChanged = !isSameForm(values, savedValues);

  function change(changes: Partial<InvocationLoggingFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function save(): Promise<void> {
    if (!values.enabled) {
      await deleteLogging.mutateAsync(undefined);
      notify({ type: 'success', content: 'Model invocation logging turned off.' });
      return;
    }
    const saveSettings = (roleArn: string | null) =>
      saveLogging.mutateAsync({
        ...toInvocationLogging(values, roleArn),
        loaded: loadedLogging.state,
      });
    await (usesCloudWatch(values.destination)
      ? saveWithServiceRole(values.serviceRole, BEDROCK_SERVICE_ID, saveSettings)
      : saveSettings(null));
    notify({ type: 'success', content: 'Model invocation logging settings saved.' });
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    setSaveError(undefined);
    if (hasLoggingFormErrors(errors)) return;
    setIsSaving(true);
    try {
      await save();
      onSaved();
    } catch (error) {
      const apiError = error as ApiError;
      if (!loadedLogging.reloadAfter(apiError)) setSaveError(apiError.message);
      else if (error instanceof RoleLeftBehindError) setSaveError(error.leftover);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        errorText={saveError}
        actions={
          <DoubleClickGuard>
            <Button variant="primary" disabled={!isChanged} loading={isSaving}>
              Save settings
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description={
                  <>
                    This is a region-specific setting. Use model invocation logging to collect
                    metadata, requests, and responses for all model invocations in your account.
                    This setting doesn&apos;t apply to Knowledge Bases. Enable CloudWatch logs for
                    individual Knowledge Bases on the{' '}
                    <RouterLink href={bedrockPaths.knowledgeBases}>Knowledge Base</RouterLink> page.
                  </>
                }
              >
                Model invocation logging
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Toggle
                checked={values.enabled}
                onChange={({ detail }) => change({ enabled: detail.checked })}
                description="Enabling model invocation logging will start publishing invocation logs."
              >
                Model invocation logging
              </Toggle>
              {values.enabled && (
                <SpaceBetween size="l">
                  <FormField label="Select the data types to include with logs">
                    <SpaceBetween size="xs">
                      {DATA_TYPES.map(({ key, label }) => (
                        <Checkbox
                          key={key}
                          checked={values.dataTypes[key]}
                          onChange={({ detail }) =>
                            change({ dataTypes: { ...values.dataTypes, [key]: detail.checked } })
                          }
                        >
                          {label}
                        </Checkbox>
                      ))}
                    </SpaceBetween>
                  </FormField>
                  <FormField label="Select the logging destinations">
                    <RadioGroup
                      value={values.destination}
                      onChange={({ detail }) =>
                        change({ destination: detail.value as LoggingDestination })
                      }
                      items={[
                        { value: 's3', label: 'S3 only' },
                        { value: 'cloudWatch', label: 'CloudWatch Logs only' },
                        { value: 'both', label: 'Both S3 and CloudWatch Logs' },
                      ]}
                    />
                  </FormField>
                  {usesS3(values.destination) && (
                    <SpaceBetween size="xs">
                      <Header variant="h3">S3 configurations</Header>
                      <FormField label="S3 location" errorText={shownErrors?.s3Uri ?? undefined}>
                        <S3LocationField
                          value={values.s3Uri}
                          onChange={(s3Uri) => change({ s3Uri })}
                          ariaLabel="S3 location"
                          placeholder="s3://bucket/prefix"
                          invalid={Boolean(shownErrors?.s3Uri)}
                        />
                      </FormField>
                    </SpaceBetween>
                  )}
                  {usesCloudWatch(values.destination) && (
                    <SpaceBetween size="xs">
                      <Header variant="h3">CloudWatch Logs configurations</Header>
                      <SpaceBetween size="l">
                        <LogGroupSelect
                          value={values.logGroupName}
                          onChange={(logGroupName) => change({ logGroupName })}
                          errorText={shownErrors?.logGroupName ?? null}
                        />
                        <FormField
                          label="Choose a method to authorize Bedrock"
                          description="Amazon Bedrock assumes this role to publish the logs to CloudWatch Logs."
                        >
                          <ServiceRoleField
                            value={values.serviceRole}
                            onChange={(serviceRole) => change({ serviceRole })}
                            defaultRoleName={defaultRoleName}
                            errorText={shownErrors?.serviceRole}
                          />
                        </FormField>
                        <FormField
                          label={optionalLabel('S3 bucket for large data delivery')}
                          description="Log records larger than 100 KB and binary image data are delivered to this S3 location."
                          errorText={shownErrors?.largeDataS3Uri ?? undefined}
                        >
                          <S3LocationField
                            value={values.largeDataS3Uri}
                            onChange={(largeDataS3Uri) => change({ largeDataS3Uri })}
                            ariaLabel="S3 bucket for large data delivery"
                            placeholder="s3://bucket/prefix"
                            invalid={Boolean(shownErrors?.largeDataS3Uri)}
                          />
                        </FormField>
                      </SpaceBetween>
                    </SpaceBetween>
                  )}
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          {loadedLogging.hasChanged && <ChangedLoggingAlert stored={loadedLogging.state} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
