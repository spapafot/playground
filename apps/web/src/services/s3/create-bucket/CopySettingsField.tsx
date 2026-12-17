import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { BucketBrowser } from '../../../components/S3LocationField';
import { s3Api } from '../s3-api';
import type { BucketPermissions, BucketProperties } from '../s3-types';
import { parseS3Uri } from '../s3-uri';

export type CopySettings = (properties: BucketProperties, permissions: BucketPermissions) => void;

/** "Choose bucket": fills the form with the settings of an existing bucket. */
export function CopySettingsField({ onCopy }: { onCopy: CopySettings }) {
  const [isChoosing, setIsChoosing] = useState(false);
  const loadSettings = useMutation<[BucketProperties, BucketPermissions], ApiError, string>({
    mutationFn: (uri) => {
      const bucketName = parseS3Uri(uri)?.bucket ?? uri;
      return Promise.all([
        s3Api.getBucketProperties(bucketName),
        s3Api.getBucketPermissions(bucketName),
      ]);
    },
    onSuccess: ([properties, permissions]) => onCopy(properties, permissions),
  });

  return (
    <FormField
      label={
        <>
          Copy settings from existing bucket - <i>optional</i>
        </>
      }
      description="Only the bucket settings in the following configuration are copied."
      constraintText="Format: s3://bucket/prefix"
      errorText={
        loadSettings.error && `The settings could not be copied. ${loadSettings.error.message}`
      }
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        {/* Inside a form a Cloudscape Button submits it unless told otherwise */}
        <Button
          formAction="none"
          loading={loadSettings.isPending}
          onClick={() => setIsChoosing(true)}
        >
          Choose bucket
        </Button>
        {loadSettings.isSuccess && <span>{loadSettings.variables}</span>}
      </SpaceBetween>
      {isChoosing && (
        <BucketBrowser
          serviceId="s3"
          onDismiss={() => setIsChoosing(false)}
          onChoose={(uri) => {
            setIsChoosing(false);
            loadSettings.mutate(uri);
          }}
        />
      )}
    </FormField>
  );
}
