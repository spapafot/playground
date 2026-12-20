import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  type AccessLogFormatName,
  type AccessLogFormats,
  type AccessLogSettings,
  logGroupArn,
  toDestinationArn,
  validateAccessLog,
} from './access-log-model';
import { type AccessLogChange, useLogGroupOptions } from './http-logging-queries';

interface EditAccessLogModalProps {
  stage: { name: string; accessLog: AccessLogSettings | null };
  /** Saves the settings of the stage's kind of API; null input turns access logging off. */
  save: UseMutationResult<unknown, ApiError, AccessLogChange>;
  /** The preset formats with that kind's fields; a stage without settings starts with JSON. */
  formats: AccessLogFormats;
  onDismiss: () => void;
}

/** Built without a capture: the console's access log settings of an HTTP or WebSocket stage. */
export function EditAccessLogModal({ stage, save, formats, onDismiss }: EditAccessLogModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const logGroups = useLogGroupOptions();
  const formatNames = Object.keys(formats) as AccessLogFormatName[];
  const [enabled, setEnabled] = useState(stage.accessLog !== null);
  const [destination, setDestination] = useState(stage.accessLog?.destinationArn ?? '');
  const [format, setFormat] = useState(stage.accessLog?.format ?? formats.JSON);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = enabled && hasSubmitted ? validateAccessLog(destination, format) : {};

  function submit(): void {
    setHasSubmitted(true);
    const currentErrors = validateAccessLog(destination, format);
    if (enabled && (currentErrors.destination || currentErrors.format)) return;
    save.mutate(
      {
        stageName: stage.name,
        input: enabled ? { destinationArn: toDestinationArn(destination), format } : null,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the access logging of stage ${stage.name}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to update the access logging of stage ${stage.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit access logging"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Access logging"
          description="API Gateway writes one line for each request to a CloudWatch Logs log group."
        >
          <Toggle checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
            Turn on
          </Toggle>
        </FormField>
        {enabled && (
          <>
            <FormField
              label="Log destination"
              description="The log group must exist already. Choose one or enter its name or ARN."
              errorText={errors.destination}
            >
              <Autosuggest
                value={destination}
                options={(logGroups.data ?? []).map((group) => ({
                  value: logGroupArn(group.name),
                  label: group.name,
                }))}
                placeholder="arn:aws:logs:us-east-1:000000000000:log-group:<name>"
                ariaLabel="Log destination"
                enteredTextLabel={(value) => `Use "${value}"`}
                statusType={logGroups.isPending ? 'loading' : 'finished'}
                loadingText="Loading log groups"
                empty="No log groups"
                onChange={({ detail }) => setDestination(detail.value)}
              />
            </FormField>
            <FormField
              label="Log format"
              description="Use $context variables. The format must include $context.requestId."
              errorText={errors.format}
            >
              <SpaceBetween size="xs">
                <SpaceBetween direction="horizontal" size="xs">
                  {formatNames.map((name) => (
                    <Button
                      key={name}
                      ariaLabel={`Use the ${name} format`}
                      onClick={() => setFormat(formats[name])}
                    >
                      {name}
                    </Button>
                  ))}
                </SpaceBetween>
                <Textarea
                  value={format}
                  rows={4}
                  ariaLabel="Log format"
                  onChange={({ detail }) => setFormat(detail.value)}
                />
              </SpaceBetween>
            </FormField>
          </>
        )}
      </SpaceBetween>
    </Modal>
  );
}
