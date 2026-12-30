import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import { firehosePaths } from '../services/firehose/firehose-paths';
import { kinesisPaths } from '../services/kinesis/kinesis-paths';
import {
  listStreamOptions,
  type StreamOption,
  streamOptionsQueryKey,
  type StreamService,
  unusableReason,
} from './stream-options';

interface ServiceTexts {
  label: string;
  /** In lower case or as the service writes it, for "Loading ..." and "Refresh ...". */
  streams: string;
  placeholder: string;
  createLabel: string;
  createHref: string;
}

const ACCOUNT_PART = '<region>:<account id>';

const TEXTS: Readonly<Record<StreamService, ServiceTexts>> = {
  kinesis: {
    label: 'Kinesis data stream',
    streams: 'data streams',
    placeholder: `arn:aws:kinesis:${ACCOUNT_PART}:stream/<name>`,
    createLabel: 'Create data stream',
    createHref: kinesisPaths.createDataStream,
  },
  firehose: {
    label: 'Firehose stream',
    streams: 'Firehose streams',
    placeholder: `arn:aws:firehose:${ACCOUNT_PART}:deliverystream/<name>`,
    createLabel: 'Create Firehose stream',
    createHref: firehosePaths.createStream,
  },
};

export interface StreamFieldProps {
  service: StreamService;
  /** The ARN of the stream. It can be typed, and doesn't have to be in the list. */
  value: string;
  onChange: (arn: string) => void;
  errorText?: string;
  label?: string;
  description?: string;
  disabled?: boolean;
  /** The form of CloudWatch Logs, the only sender for a stream that decompresses its records. */
  sendsLogs?: boolean;
}

/**
 * Chooses a Kinesis data stream or a Firehose stream for the forms of other services. A typed ARN
 * is always accepted, so the form still works when the list can't be loaded.
 */
export function StreamField({
  service,
  value,
  onChange,
  errorText,
  label,
  description = 'Choose a stream or enter its ARN.',
  disabled = false,
  sendsLogs = false,
}: StreamFieldProps) {
  const texts = TEXTS[service];
  const fieldLabel = label ?? texts.label;
  const streams = useQuery<StreamOption[], Error>({
    queryKey: streamOptionsQueryKey(service),
    queryFn: () => listStreamOptions(service),
    enabled: !disabled,
    retry: false,
  });
  const options = (streams.data ?? []).map((stream) => {
    const reason = unusableReason(stream, { sendsLogs });
    return {
      value: stream.arn,
      label: stream.name,
      description: stream.arn,
      disabled: reason !== undefined,
      tags: reason ? [reason] : undefined,
    };
  });

  return (
    <FormField
      label={fieldLabel}
      description={description}
      errorText={errorText}
      constraintText={
        streams.isError
          ? `The ${texts.streams} couldn't be loaded: ${streams.error.message} Enter the ARN instead.`
          : undefined
      }
      secondaryControl={
        disabled ? undefined : (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              formAction="none"
              iconName="refresh"
              ariaLabel={`Refresh ${texts.streams}`}
              loading={streams.isFetching}
              onClick={() => void streams.refetch()}
            />
            <Button href={texts.createHref} target="_blank" iconName="external" iconAlign="right">
              {texts.createLabel}
            </Button>
          </SpaceBetween>
        )
      }
    >
      <Autosuggest
        value={value}
        options={options}
        statusType={streams.isPending ? 'loading' : streams.isError ? 'error' : 'finished'}
        loadingText={`Loading ${texts.streams}`}
        errorText={`The ${texts.streams} couldn't be loaded`}
        empty={`No ${texts.streams}`}
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder={texts.placeholder}
        ariaLabel={fieldLabel}
        filteringType="auto"
        disabled={disabled}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
