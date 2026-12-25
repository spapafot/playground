import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';

import { useAllocateElasticIp, useElasticIps } from '../../ec2/elastic-ips/elastic-ips-queries';
import { LookupSelect } from '../components/LookupSelect';
import { useFormFlash } from '../../../shell/use-form-flash';

const FLASH_ID = 'vpc-nat-gateway-allocate-elastic-ip';

interface ElasticIpFieldProps {
  controlId: string;
  label: string;
  isOptional?: boolean;
  description?: string;
  selectedAllocationId: string | null;
  onChange: (allocationId: string | null) => void;
  /** Allocation IDs another field of the form already uses. */
  excludedAllocationIds?: readonly (string | null)[];
  disabled?: boolean;
  errorText?: string;
}

/** An Elastic IP that nothing uses yet, with the console's "Allocate Elastic IP" button. */
export function ElasticIpField({
  controlId,
  label,
  isOptional = false,
  description,
  selectedAllocationId,
  onChange,
  excludedAllocationIds = [],
  disabled = false,
  errorText,
}: ElasticIpFieldProps) {
  const addresses = useElasticIps();
  const allocate = useAllocateElasticIp();
  const flash = useFormFlash(FLASH_ID);
  const options = (addresses.data ?? [])
    .filter(
      (address) =>
        address.associationId === null && !excludedAllocationIds.includes(address.allocationId),
    )
    .map((address) => ({
      value: address.allocationId,
      label: address.allocationId,
      labelTag: address.name ?? undefined,
      description: address.publicIp,
    }));

  function allocateAddress(): void {
    allocate.mutate(
      { tags: [] },
      {
        onSuccess: ({ allocationId, publicIp }) => {
          flash.reportSuccess(`Elastic IP address ${publicIp} (${allocationId}) allocated.`);
          onChange(allocationId);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to allocate an Elastic IP address'),
      },
    );
  }

  return (
    <FormField
      controlId={controlId}
      label={
        <>
          {label}
          {isOptional && <i> - optional</i>}
        </>
      }
      description={description}
      errorText={errorText}
      secondaryControl={
        <Button
          formAction="none"
          disabled={disabled}
          loading={allocate.isPending}
          onClick={allocateAddress}
        >
          Allocate Elastic IP
        </Button>
      }
    >
      <LookupSelect
        controlId={controlId}
        lookup={addresses}
        options={[...(isOptional ? [{ value: '', label: 'None' }] : []), ...options]}
        selectedValue={selectedAllocationId ?? (isOptional ? '' : null)}
        onChange={(value) => onChange(value || null)}
        resourceLabel="Elastic IP addresses"
        placeholder="Select an Elastic IP"
        empty="No free Elastic IP addresses"
        disabled={disabled}
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}
