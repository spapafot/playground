import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDomainNames } from '../domain-names/domain-names-queries';
import { useCreateAccessAssociation, useExecuteApiEndpoints } from './access-associations-queries';

type QueryStatus = { isPending: boolean; isError: boolean };

function statusType(query: QueryStatus): 'loading' | 'error' | 'finished' {
  if (query.isPending) return 'loading';
  return query.isError ? 'error' : 'finished';
}

/** Built without a capture: associate a VPC endpoint with a private domain name. */
export function CreateAccessAssociationModal({ onDismiss }: { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateAccessAssociation();
  const domainNames = useDomainNames();
  const endpoints = useExecuteApiEndpoints();
  const [domainNameArn, setDomainNameArn] = useState<string | null>(null);
  const [vpcEndpointId, setVpcEndpointId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const domainError = domainNameArn ? undefined : 'Choose a private domain name.';
  const endpointError = vpcEndpointId ? undefined : 'Choose a VPC endpoint.';

  const domainOptions = (domainNames.data ?? [])
    .filter((domain) => domain.endpointType === 'PRIVATE' && domain.arn !== null)
    .map((domain) => ({
      value: domain.arn ?? '',
      label: domain.domainName,
      description: domain.domainNameId ?? undefined,
    }));
  const endpointOptions = (endpoints.data ?? []).map((endpoint) => ({
    value: endpoint.id,
    label: endpoint.id,
    description: endpoint.vpcId ?? undefined,
  }));

  function submit(): void {
    setHasSubmitted(true);
    if (!domainNameArn || !vpcEndpointId) return;
    create.mutate(
      { domainNameArn, vpcEndpointId },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully associated VPC endpoint ${vpcEndpointId}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to create the access association'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Create domain name access association"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={create.isPending} onClick={submit}>
              Create association
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Private custom domain name"
          errorText={hasSubmitted ? domainError : undefined}
        >
          <Select
            selectedOption={domainOptions.find((option) => option.value === domainNameArn) ?? null}
            options={domainOptions}
            placeholder="Choose a private domain name"
            ariaLabel="Private custom domain name"
            statusType={statusType(domainNames)}
            loadingText="Loading domain names"
            errorText="The domain names could not be loaded."
            empty="No private domain names"
            invalid={hasSubmitted && domainError !== undefined}
            onChange={({ detail }) => setDomainNameArn(detail.selectedOption.value ?? null)}
          />
        </FormField>
        <FormField
          label="VPC endpoint"
          description="Interface endpoints of execute-api. Create one in VPC > Endpoints."
          errorText={hasSubmitted ? endpointError : undefined}
        >
          <Select
            selectedOption={
              endpointOptions.find((option) => option.value === vpcEndpointId) ?? null
            }
            options={endpointOptions}
            placeholder="Choose a VPC endpoint"
            ariaLabel="VPC endpoint"
            statusType={statusType(endpoints)}
            loadingText="Loading VPC endpoints"
            errorText="The VPC endpoints could not be loaded."
            empty="No execute-api VPC endpoints"
            invalid={hasSubmitted && endpointError !== undefined}
            onChange={({ detail }) => setVpcEndpointId(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
