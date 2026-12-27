import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatStateLabel } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  useInstanceOptions,
  useNetworkInterfaces,
} from '../network-interfaces/network-interfaces-queries';
import { ASSOCIATE_SEARCH_PARAMS } from './elastic-ip-paths';
import { useAssociateElasticIp, useElasticIp } from './elastic-ips-queries';

type ResourceType = 'instance' | 'network-interface';

function lookupProps(lookup: { isPending: boolean; isError: boolean }, loadingText: string) {
  if (lookup.isPending) return { statusType: 'loading' as const, loadingText };
  if (lookup.isError)
    return { statusType: 'error' as const, errorText: 'The list could not be loaded.' };
  return { statusType: 'finished' as const };
}

export function AssociateElasticIpPage() {
  const { allocationId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const address = useElasticIp(allocationId);
  const instances = useInstanceOptions();
  const networkInterfaces = useNetworkInterfaces();
  const associate = useAssociateElasticIp(allocationId);
  const presetInterfaceId = searchParams.get(ASSOCIATE_SEARCH_PARAMS.networkInterfaceId);
  const [resourceType, setResourceType] = useState<ResourceType>(
    presetInterfaceId ? 'network-interface' : 'instance',
  );
  const [instanceId, setInstanceId] = useState<string | null>(
    searchParams.get(ASSOCIATE_SEARCH_PARAMS.instanceId),
  );
  const [networkInterfaceId, setNetworkInterfaceId] = useState<string | null>(presetInterfaceId);
  const [privateIpAddress, setPrivateIpAddress] = useState<string | null>(null);
  const [allowReassociation, setAllowReassociation] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const publicIp = address.data?.publicIp ?? allocationId;

  const instanceOptions: SelectProps.Option[] = (instances.data ?? []).map((instance) => ({
    value: instance.instanceId,
    label: instance.instanceId,
    description: instance.name ?? undefined,
    tags: [formatStateLabel(instance.state), instance.availabilityZone ?? ''].filter(Boolean),
  }));
  const interfaceOptions: SelectProps.Option[] = (networkInterfaces.data ?? [])
    // The interface of a NAT gateway or an endpoint gets its address from its service
    .filter(({ requesterManaged }) => !requesterManaged)
    .map((networkInterface) => ({
      value: networkInterface.networkInterfaceId,
      label: networkInterface.networkInterfaceId,
      description: networkInterface.description || networkInterface.name || undefined,
      tags: [
        networkInterface.privateIpAddress ?? '',
        networkInterface.availabilityZone ?? '',
      ].filter(Boolean),
    }));
  const chosenInterface = networkInterfaces.data?.find(
    (networkInterface) => networkInterface.networkInterfaceId === networkInterfaceId,
  );
  const privateAddresses =
    resourceType === 'instance'
      ? (instances.data?.find((instance) => instance.instanceId === instanceId)
          ?.privateIpAddresses ?? [])
      : [
          ...(chosenInterface?.privateIpAddress ? [chosenInterface.privateIpAddress] : []),
          ...(chosenInterface?.secondaryPrivateIpAddresses ?? []),
        ];
  const privateIpOptions = privateAddresses.map((ip) => ({ value: ip, label: ip }));
  const targetId = resourceType === 'instance' ? instanceId : networkInterfaceId;
  const targetError = targetId
    ? undefined
    : resourceType === 'instance'
      ? 'Choose an instance.'
      : 'Choose a network interface.';

  function changeResourceType(next: ResourceType): void {
    setResourceType(next);
    setPrivateIpAddress(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!targetId) return;
    associate.mutate(
      {
        instanceId: resourceType === 'instance' ? targetId : undefined,
        networkInterfaceId: resourceType === 'network-interface' ? targetId : undefined,
        privateIpAddress: privateIpAddress ?? undefined,
        allowReassociation,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Elastic IP address associated successfully.' });
          navigate(ec2Paths.elasticIp(allocationId));
        },
        onError: (error) => reportError(error, 'Failed to associate Elastic IP address'),
      },
    );
  }

  if (isNotFound(address.error)) {
    return (
      <NotFoundState
        title="Elastic IP address not found"
        message={`The Elastic IP address ${allocationId} does not exist in this Region.`}
        backHref={ec2Paths.elasticIps}
        backText="Back to Elastic IP addresses"
      />
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Associate Elastic IP address" />}
            description={`Choose the instance or network interface to associate to this Elastic IP address (${publicIp})`}
          >
            Associate Elastic IP address
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Associate"
            isSubmitting={associate.isPending}
            onCancel={() => navigate(ec2Paths.elasticIp(allocationId))}
          />
        }
      >
        <SpaceBetween size="l">
          {address.error && (
            <ResourceErrorAlert
              error={address.error}
              resourceLabel="Elastic IP address"
              onRetry={() => void address.refetch()}
            />
          )}
          <Container header={<Header variant="h2">Elastic IP address: {publicIp}</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Resource type"
                description="Choose the type of resource with which to associate the Elastic IP address."
              >
                <RadioGroup
                  ariaLabel="Resource type"
                  value={resourceType}
                  items={[
                    { value: 'instance', label: 'Instance' },
                    { value: 'network-interface', label: 'Network interface' },
                  ]}
                  onChange={({ detail }) => changeResourceType(detail.value as ResourceType)}
                />
              </FormField>
              <Alert type="info">
                If you associate an Elastic IP address to an instance that already has an Elastic IP
                address associated, this previously associated Elastic IP address will be
                disassociated, but the address will still be allocated to your account.
              </Alert>
              {resourceType === 'instance' ? (
                <FormField
                  label="Instance"
                  controlId="associate-instance"
                  errorText={hasSubmitted ? targetError : undefined}
                >
                  <Select
                    controlId="associate-instance"
                    placeholder="Choose an instance"
                    filteringType="auto"
                    empty="No instances found"
                    options={instanceOptions}
                    selectedOption={
                      instanceOptions.find((option) => option.value === instanceId) ?? null
                    }
                    onChange={({ detail }) => {
                      setInstanceId(detail.selectedOption.value ?? null);
                      setPrivateIpAddress(null);
                    }}
                    {...lookupProps(instances, 'Loading instances')}
                  />
                </FormField>
              ) : (
                <FormField
                  label="Network interface"
                  controlId="associate-network-interface"
                  errorText={hasSubmitted ? targetError : undefined}
                >
                  <Select
                    controlId="associate-network-interface"
                    placeholder="Choose a network interface"
                    filteringType="auto"
                    empty="No network interfaces found"
                    options={interfaceOptions}
                    selectedOption={
                      interfaceOptions.find((option) => option.value === networkInterfaceId) ?? null
                    }
                    onChange={({ detail }) => {
                      setNetworkInterfaceId(detail.selectedOption.value ?? null);
                      setPrivateIpAddress(null);
                    }}
                    {...lookupProps(networkInterfaces, 'Loading network interfaces')}
                  />
                </FormField>
              )}
              <FormField
                label="Private IP address"
                controlId="associate-private-ip"
                description="The private IP address with which to associate the Elastic IP address. The primary address is used when you leave it empty."
              >
                <Select
                  controlId="associate-private-ip"
                  placeholder="Choose a private IP address"
                  disabled={!targetId}
                  empty="No private IP addresses"
                  options={privateIpOptions}
                  selectedOption={
                    privateIpOptions.find((option) => option.value === privateIpAddress) ?? null
                  }
                  onChange={({ detail }) =>
                    setPrivateIpAddress(detail.selectedOption.value ?? null)
                  }
                />
              </FormField>
              <FormField label="Reassociation">
                <Checkbox
                  checked={allowReassociation}
                  onChange={({ detail }) => setAllowReassociation(detail.checked)}
                >
                  Allow this Elastic IP address to be reassociated
                </Checkbox>
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
