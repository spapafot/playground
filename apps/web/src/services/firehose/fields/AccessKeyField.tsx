import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { ResourceLink } from '../../eventbridge/components/ResourceLink';
import type { HttpDestinationValues } from './destination-values';

interface AccessKeyFieldProps {
  values: HttpDestinationValues;
  /** The endpoint that is stored, for an edit. Firehose doesn't tell its access key. */
  opened?: HttpDestinationValues;
  onChange: (changes: Partial<HttpDestinationValues>) => void;
}

interface AccessKeyState {
  secretArn?: string;
  isEdit: boolean;
  losesAccessKey: boolean;
}

function describeField({ secretArn, isEdit, losesAccessKey }: AccessKeyState): ReactNode {
  if (secretArn) {
    return (
      <>
        The endpoint takes its access key from the secret <ResourceLink arn={secretArn} /> in AWS
        Secrets Manager. Change it there.
      </>
    );
  }
  if (!isEdit) {
    return 'Amazon Data Firehose sends the key with each call, in the header X-Amz-Firehose-Access-Key.';
  }
  const note = 'Firehose does not show a stored access key, or whether there is one.';
  return losesAccessKey ? note : `${note} Leave the field empty to keep it.`;
}

export function AccessKeyField({ values, opened, onChange }: AccessKeyFieldProps) {
  const { secretArn } = values;
  const losesAccessKey =
    opened !== undefined &&
    !secretArn &&
    !values.accessKey &&
    (values.url.trim() !== opened.url || values.endpointName.trim() !== opened.endpointName);

  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <>
            Access key - <i>optional</i>
          </>
        }
        description={describeField({ secretArn, isEdit: opened !== undefined, losesAccessKey })}
      >
        <Input
          type="password"
          value={values.accessKey}
          placeholder="Enter an access key"
          autoComplete={false}
          disabled={secretArn !== undefined}
          onChange={({ detail }) => onChange({ accessKey: detail.value })}
        />
      </FormField>
      {losesAccessKey && (
        <Alert type="warning">
          Firehose forgets the access key when the URL or the name of the endpoint changes. If the
          endpoint needs one, enter it again.
        </Alert>
      )}
    </SpaceBetween>
  );
}
