import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import { OptionalLabel } from '../components/OptionalLabel';

interface NetworkServicesFieldProps {
  mirrorsAmazonDns: boolean;
  onChange: (mirrorsAmazonDns: boolean) => void;
}

export function NetworkServicesField({ mirrorsAmazonDns, onChange }: NetworkServicesFieldProps) {
  return (
    <FormField
      label={<OptionalLabel text="Network services" />}
      description="All inbound and outbound traffic of a chosen network service is mirrored."
    >
      <Checkbox checked={mirrorsAmazonDns} onChange={({ detail }) => onChange(detail.checked)}>
        amazon-dns
      </Checkbox>
    </FormField>
  );
}
