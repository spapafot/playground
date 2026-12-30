import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { KEY_VALUE_STORE_RUNTIME, RUNTIMES } from './function-form';

export function DescriptionField({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (description: string) => void;
}) {
  return (
    <FormField
      label={
        <span>
          Description - <i>optional</i>
        </span>
      }
      description="Enter a description for the function."
      errorText={error}
    >
      <Input value={value} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}

export function RuntimeField({
  value,
  hasKeyValueStore = false,
  onChange,
}: {
  value: string;
  hasKeyValueStore?: boolean;
  onChange: (runtime: string) => void;
}) {
  return (
    <FormField
      label="Runtime"
      info={<InfoLink topic="Function runtime" />}
      description="Select the version of JavaScript for this function to run in."
      warningText={
        hasKeyValueStore &&
        value !== KEY_VALUE_STORE_RUNTIME &&
        `This function has a KeyValueStore, which needs ${KEY_VALUE_STORE_RUNTIME}.`
      }
    >
      <Tiles
        value={value}
        columns={2}
        ariaLabel="Runtime"
        items={RUNTIMES.map((runtime) => ({ ...runtime, label: runtime.value }))}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
