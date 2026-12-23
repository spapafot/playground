import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useUpdateReverseDns } from './elastic-ips-queries';
import type { ElasticIpSummary } from './elastic-ip-types';

const MAX_DOMAIN_NAME_LENGTH = 253;
// At least two labels of letters, digits and hyphens; EC2 refuses a single label
const DOMAIN_NAME_PATTERN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i;

function domainNameError(domainName: string): string | undefined {
  if (!domainName) return undefined;
  if (domainName.length <= MAX_DOMAIN_NAME_LENGTH && DOMAIN_NAME_PATTERN.test(domainName)) {
    return undefined;
  }
  return 'Enter a domain name such as mail.example.com.';
}

/** EC2 stores the name with a trailing dot, which nobody types. */
function withoutTrailingDot(domainName: string): string {
  return domainName.replace(/\.$/, '');
}

interface UpdateReverseDnsModalProps {
  address: ElasticIpSummary;
  onDismiss: () => void;
}

/** "Update reverse DNS"; an empty domain name removes the record. Mount it only while open. */
export function UpdateReverseDnsModal({ address, onDismiss }: UpdateReverseDnsModalProps) {
  const { notify } = useNotifications();
  const update = useUpdateReverseDns(address.allocationId);
  const [domainName, setDomainName] = useState(withoutTrailingDot(address.reverseDnsRecord ?? ''));
  const [isChecked, setIsChecked] = useState(false);
  const name = withoutTrailingDot(domainName.trim());
  const nameError = domainNameError(name);

  function confirm(): void {
    setIsChecked(true);
    if (nameError) return;
    update.mutate(name || null, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: name
            ? `Successfully updated the reverse DNS record of ${address.publicIp}`
            : `Successfully removed the reverse DNS record of ${address.publicIp}`,
        });
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Update reverse DNS"
      confirmationText="update"
      fieldLabel="Enter update to confirm."
      confirmLabel="Update"
      loading={update.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {update.error && <Alert type="error">{update.error.message}</Alert>}
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Elastic IP address', value: address.publicIp },
            { label: 'Allocation ID', value: address.allocationId },
          ]}
        />
        <FormField
          label="Reverse DNS domain name"
          description="Clear the domain name to remove the reverse DNS record."
          errorText={isChecked ? nameError : undefined}
        >
          <Input
            value={domainName}
            placeholder="mail.example.com"
            onChange={({ detail }) => setDomainName(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
