import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type CSSProperties, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../api/client';
import {
  bucketUri,
  listS3BucketOptions,
  type S3BucketOption,
  s3BucketsQueryKey,
} from './s3-location';

export interface S3LocationFieldProps {
  /** The API module that lists the buckets (GET /api/<service>/s3-buckets), e.g. "bedrock". */
  serviceId: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
}

/** The "Browse S3" dialog: lists the buckets and hands back the URI of the chosen one. */
export function BucketBrowser({
  serviceId,
  onDismiss,
  onChoose,
}: {
  serviceId: string;
  onDismiss: () => void;
  onChoose: (uri: string) => void;
}) {
  const {
    data: buckets,
    isPending,
    error,
  } = useQuery<S3BucketOption[], ApiError>({
    queryKey: s3BucketsQueryKey(serviceId),
    queryFn: () => listS3BucketOptions(serviceId),
  });
  const [bucket, setBucket] = useState<string | null>(null);
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Choose an S3 bucket"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!bucket}
              onClick={() => bucket && onChoose(bucketUri(bucket))}
            >
              Choose
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {isPending ? (
        <StatusIndicator type="loading">Loading buckets</StatusIndicator>
      ) : error ? (
        <StatusIndicator type="error">The buckets could not be loaded.</StatusIndicator>
      ) : (buckets ?? []).length === 0 ? (
        <Box color="text-body-secondary">No buckets. Create one in S3 first.</Box>
      ) : (
        <RadioGroup
          ariaLabel="Buckets"
          value={bucket}
          onChange={({ detail }) => setBucket(detail.value)}
          items={(buckets ?? []).map(({ name }) => ({ value: name, label: name }))}
        />
      )}
    </Modal>
  );
}

const ROW_STYLE: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
// Wide enough for a long URI, but never wider than the form in a narrow window
const INPUT_STYLE: CSSProperties = { flex: '0 1 360px', minWidth: 0 };

/** An S3 URI input with the console's "Browse S3" button; wrap it in a FormField. */
export function S3LocationField({
  serviceId,
  value,
  onChange,
  ariaLabel,
  placeholder = 's3://bucket/prefix/',
  invalid,
  disabled,
}: S3LocationFieldProps) {
  const [browsing, setBrowsing] = useState(false);
  return (
    <div style={ROW_STYLE}>
      <div style={INPUT_STYLE}>
        <Input
          value={value}
          onChange={({ detail }) => onChange(detail.value)}
          ariaLabel={ariaLabel}
          placeholder={placeholder}
          invalid={invalid}
          disabled={disabled}
        />
      </div>
      {/* Inside a form a Cloudscape Button submits it unless told otherwise */}
      <Button formAction="none" disabled={disabled} onClick={() => setBrowsing(true)}>
        Browse S3
      </Button>
      {browsing && (
        <BucketBrowser
          serviceId={serviceId}
          onDismiss={() => setBrowsing(false)}
          onChoose={(uri) => {
            onChange(uri);
            setBrowsing(false);
          }}
        />
      )}
    </div>
  );
}
