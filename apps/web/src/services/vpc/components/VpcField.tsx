import FormField from '@cloudscape-design/components/form-field';
import type { ReactNode } from 'react';

import { VpcSelect } from '../../ec2/components/VpcSelect';

interface VpcFieldProps {
  label?: ReactNode;
  description: string;
  controlId: string;
  vpcId: string | null;
  errorText?: string;
  onChange: (vpcId: string) => void;
}

/** The VPC picker with its label, description and error. */
export function VpcField({
  label = 'VPC',
  description,
  controlId,
  vpcId,
  errorText,
  onChange,
}: VpcFieldProps) {
  return (
    <FormField label={label} description={description} controlId={controlId} errorText={errorText}>
      <VpcSelect
        controlId={controlId}
        selectedVpcId={vpcId}
        invalid={errorText !== undefined}
        onChange={onChange}
      />
    </FormField>
  );
}
