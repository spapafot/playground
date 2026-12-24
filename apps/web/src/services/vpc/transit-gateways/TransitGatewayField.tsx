import FormField from '@cloudscape-design/components/form-field';

import { LookupSelect } from '../components/LookupSelect';
import { formatIdWithName } from '../vpc-format';
import { useTransitGateways } from './transit-gateways-queries';

interface TransitGatewayFieldProps {
  label?: string;
  description: string;
  controlId: string;
  transitGatewayId: string | null;
  showErrors: boolean;
  onChange: (transitGatewayId: string) => void;
}

/** The picker of a transit gateway that is ready to be used. */
export function TransitGatewayField({
  label = 'Transit gateway ID',
  description,
  controlId,
  transitGatewayId,
  showErrors,
  onChange,
}: TransitGatewayFieldProps) {
  const gateways = useTransitGateways();
  return (
    <FormField
      label={label}
      description={description}
      controlId={controlId}
      errorText={showErrors && !transitGatewayId ? 'Select a transit gateway.' : undefined}
    >
      <LookupSelect
        controlId={controlId}
        lookup={gateways}
        options={(gateways.data ?? [])
          .filter((gateway) => gateway.state === 'available')
          .map(({ transitGatewayId: id, name }) => ({
            value: id,
            label: formatIdWithName(id, name),
          }))}
        selectedValue={transitGatewayId}
        onChange={onChange}
        resourceLabel="transit gateways"
        placeholder="Select a transit gateway"
      />
    </FormField>
  );
}
