import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { reapplyFields } from '../../../../utils/edited-form';
import { useStoredForm } from '../../components/use-stored-form';
import { useBuckets, useUpdateBucket } from '../storage-queries';
import type { BucketAccessLogConfig, BucketSummary } from '../storage-types';

const MAX_PREFIX_LENGTH = 100;
const PREFIX_PATTERN = /^[\w/!.*')(-]+$/;

interface LoggingValues {
  isEnabled: boolean;
  destination: string | null;
  prefix: string;
  /** What the fields were filled from. */
  stored: BucketAccessLogConfig;
}

/** Where the logs go is one decision, so the three fields go together. */
function reapplyLogging(
  opened: LoggingValues,
  current: LoggingValues,
  reopened: LoggingValues,
): LoggingValues {
  return reapplyFields(opened, current, reopened, [['isEnabled', 'destination', 'prefix']]);
}

function prefixError(prefix: string): string | null {
  if (!prefix) return null;
  if (prefix.length > MAX_PREFIX_LENGTH) return `Use at most ${MAX_PREFIX_LENGTH} characters.`;
  if (!PREFIX_PATTERN.test(prefix)) {
    return "Use letters, numbers and the characters / ! - _ . * ' ( ).";
  }
  return prefix.endsWith('/') ? null : 'End the prefix with /, so that the logs get a folder.';
}

function storedText({ enabled, destination, prefix }: BucketAccessLogConfig): string {
  if (!enabled) return 'access logging is off';
  return `logs go to ${destination ?? 'no bucket'}${prefix ? ` under ${prefix}` : ''}`;
}

/** Access logging (AWS has it in the API and the CLI only): the bucket and prefix for the logs. */
export function AccessLoggingTab({ bucket }: { bucket: BucketSummary }) {
  const { accessLogConfig } = bucket;
  const form = useStoredForm<LoggingValues>(
    {
      isEnabled: accessLogConfig.enabled,
      destination: accessLogConfig.destination,
      prefix: accessLogConfig.prefix ?? '',
      stored: accessLogConfig,
    },
    reapplyLogging,
  );
  const { values, change, isChanged } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const buckets = useBuckets();
  const updateBucket = useUpdateBucket();
  const flash = useFormFlash('lightsail-access-logging');

  const prefix = values.prefix.trim();
  const noDestination = values.isEnabled && !values.destination;
  // A stored prefix was accepted as it is
  const wrongPrefix =
    values.isEnabled && prefix !== form.opened.prefix ? prefixError(prefix) : null;

  function save(): void {
    setSubmitted(true);
    if (noDestination || wrongPrefix) return;
    updateBucket.mutate(
      {
        name: bucket.name,
        changes: {
          accessLogConfig:
            values.isEnabled && values.destination
              ? { enabled: true, destination: values.destination, prefix: prefix || undefined }
              : { enabled: false },
          loaded: { accessLogConfig: form.opened.stored },
        },
      },
      {
        onSuccess: () => {
          form.markSaved(values);
          setSubmitted(false);
          flash.reportSuccess(`Saved the access logging of ${bucket.name}.`);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) {
            flash.reportFailure(error, `Failed to save the access logging of ${bucket.name}`);
          }
        },
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Keeps a record of the requests to this bucket. The emulator stores the setting but writes no log files. On AWS this setting is in the API and the CLI only, not in the console."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!isChanged} onClick={() => change(form.opened)}>
                Reset
              </Button>
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!isChanged}
                  loading={updateBucket.isPending}
                  onClick={save}
                >
                  Save
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          }
        >
          Access logging
        </Header>
      }
    >
      <SpaceBetween size="m">
        <Toggle
          checked={values.isEnabled}
          onChange={({ detail }) => change({ isEnabled: detail.checked })}
        >
          {values.isEnabled ? 'Access logging is on' : 'Access logging is off'}
        </Toggle>
        {values.isEnabled && (
          <SpaceBetween size="m">
            <FormField
              label="Destination bucket"
              description="A Lightsail bucket of this account in the same Region."
              warningText={
                values.destination === bucket.name
                  ? 'Writing the logs to the bucket itself creates more logs. Choose another bucket.'
                  : undefined
              }
              errorText={isSubmitted && noDestination ? 'Choose a bucket.' : null}
            >
              <Select
                selectedOption={
                  values.destination
                    ? { value: values.destination, label: values.destination }
                    : null
                }
                onChange={({ detail }) =>
                  change({ destination: detail.selectedOption.value ?? null })
                }
                options={(buckets.data ?? []).map(({ name }) => ({ value: name, label: name }))}
                placeholder="Choose a bucket"
                statusType={buckets.isPending ? 'loading' : buckets.isError ? 'error' : 'finished'}
                loadingText="Loading buckets"
                errorText="The buckets could not be loaded."
                recoveryText="Retry"
                onLoadItems={() => void buckets.refetch()}
                filteringType="auto"
              />
            </FormField>
            <FormField
              label="Log file prefix - optional"
              description="The folder for the log files, for example logs/."
              constraintText={`Up to ${MAX_PREFIX_LENGTH} characters, ending with /.`}
              errorText={isSubmitted ? wrongPrefix : null}
            >
              <Input
                value={values.prefix}
                placeholder="logs/"
                onChange={({ detail }) => change({ prefix: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
        {form.hasConflict && (
          <ChangedElsewhereAlert setting="The access logging">
            {`Saving again replaces what is stored now: ${storedText(accessLogConfig)}.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Container>
  );
}
