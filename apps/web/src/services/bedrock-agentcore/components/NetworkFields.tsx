import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { NetworkMode, NetworkValues } from './network-values';
import type { VpcErrors } from './vpc-values';
import { VpcFields } from './VpcFields';

interface NetworkFieldsProps {
  values: NetworkValues;
  onChange: (values: NetworkValues) => void;
  /** Shown once the form was submitted. */
  errors: VpcErrors | null;
  /** What runs in the network, for example "agent runtime". */
  subject: string;
  description?: string;
}

/** Built without a capture: the network mode and, for a VPC, its subnets and security groups. */
export function NetworkFields({
  values,
  onChange,
  errors,
  subject,
  description,
}: NetworkFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Network mode" description={description}>
        <RadioGroup
          value={values.mode}
          items={[
            {
              value: 'PUBLIC',
              label: 'Public',
              description: `The ${subject} reaches the internet and public AWS endpoints.`,
            },
            {
              value: 'VPC',
              label: 'VPC',
              description: `The ${subject} reaches the resources in your VPC.`,
            },
          ]}
          onChange={({ detail }) => onChange({ ...values, mode: detail.value as NetworkMode })}
        />
      </FormField>
      {values.mode === 'VPC' && (
        <VpcFields
          values={values}
          errors={errors}
          description={`The VPC that the ${subject} connects to.`}
          onChange={(vpc) => onChange({ ...values, ...vpc })}
        />
      )}
    </SpaceBetween>
  );
}
