import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { formatValue } from '../../ec2/ec2-format';
import { useSubnets } from '../../ec2/shared/network-queries';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useFormFlash } from '../../../shell/use-form-flash';
import { natGatewayPaths } from '../vpc-paths';
import { ElasticIpField } from './ElasticIpField';
import { validatePrivateAddress } from '../components/cidr';
import { secondaryAddresses } from './nat-gateway-format';
import { EDIT_SECONDARY_TITLE } from './nat-gateway-pages';
import type { NatGatewayAddress, NatGatewaySummary } from './nat-gateways-api';
import {
  isAddressChanging,
  type SecondaryAddressChange,
  useChangeSecondaryAddresses,
  useNatGateway,
} from './nat-gateways-queries';

const FLASH_ID = 'vpc-edit-nat-gateway-addresses';
/** The primary address counts too. */
const MAX_PUBLIC_ADDRESSES = 2;
const MAX_PRIVATE_ADDRESSES = 8;
const MAX_DRAIN_SECONDS = 4000;
/** What a save adds to a private gateway. */
type PrivateAddition = 'none' | 'auto' | 'custom';
const PRIVATE_ADDITIONS: ReadonlyArray<{ value: PrivateAddition; label: string }> = [
  { value: 'none', label: 'Do not add an address' },
  { value: 'auto', label: 'Auto-assign an address of the subnet' },
  { value: 'custom', label: 'Enter an address' },
];
const DRAIN_ERROR = `Enter a whole number of seconds from 1 to ${MAX_DRAIN_SECONDS}.`;

/** Why the gateway takes no new address right now, or undefined when it does. */
function addBlocker(gateway: NatGatewaySummary, isRemoving: boolean): string | undefined {
  const maximum =
    gateway.connectivityType === 'public' ? MAX_PUBLIC_ADDRESSES : MAX_PRIVATE_ADDRESSES;
  if (isRemoving) {
    return 'Save the removal first. The NAT gateway takes a new address once the old one is gone.';
  }
  if (gateway.addresses.some((address) => isAddressChanging(address.status))) {
    return 'An address is still being added or removed. You can add another one when that has finished.';
  }
  if (gateway.addresses.length >= maximum) {
    return `This NAT gateway has ${maximum} addresses, which is the most it can have.`;
  }
  return undefined;
}

function parseDrainSeconds(text: string): number | undefined | null {
  if (text.trim() === '') return undefined;
  const seconds = Number(text);
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_DRAIN_SECONDS ? seconds : null;
}

function addressKey(address: NatGatewayAddress): string {
  return address.associationId ?? address.privateIp ?? '';
}

interface SecondaryAddressesFormProps {
  natGateway: NatGatewaySummary;
}

function SecondaryAddressesForm({ natGateway }: SecondaryAddressesFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash(FLASH_ID);
  const change = useChangeSecondaryAddresses(natGateway.natGatewayId);
  const subnets = useSubnets(natGateway.vpcId ?? undefined);
  const [removedKeys, setRemovedKeys] = useState<readonly string[]>([]);
  const [allocationId, setAllocationId] = useState<string | null>(null);
  const [privateAddition, setPrivateAddition] = useState<PrivateAddition>('none');
  const [privateIp, setPrivateIp] = useState('');
  const [drainSeconds, setDrainSeconds] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isPublic = natGateway.connectivityType === 'public';
  const current = secondaryAddresses(natGateway);
  const removed = current.filter((address) => removedKeys.includes(addressKey(address)));
  const blocker = addBlocker(natGateway, removed.length > 0);
  const subnetCidr =
    subnets.data?.find((subnet) => subnet.subnetId === natGateway.subnetId)?.cidrBlock ?? null;
  const drain = parseDrainSeconds(drainSeconds);
  const privateIpError =
    !isPublic && !blocker && privateAddition === 'custom'
      ? validatePrivateAddress(privateIp, subnetCidr)
      : undefined;
  const detailsPath = natGatewayPaths.details(natGateway.natGatewayId);

  function pendingChange(): SecondaryAddressChange | null {
    if (removed.length > 0) {
      const maxDrainDurationSeconds = drain ?? undefined;
      return {
        remove: isPublic
          ? {
              associationIds: removed.map((address) => address.associationId ?? ''),
              maxDrainDurationSeconds,
            }
          : {
              privateIpAddresses: removed.map((address) => address.privateIp ?? ''),
              maxDrainDurationSeconds,
            },
      };
    }
    if (blocker) return null;
    if (isPublic) return allocationId ? { add: { allocationIds: [allocationId] } } : null;
    if (privateAddition === 'auto') return { add: { privateIpAddressCount: 1 } };
    return privateAddition === 'custom'
      ? { add: { privateIpAddresses: [privateIp.trim()] } }
      : null;
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (privateIpError || (removed.length > 0 && drain === null)) return;
    const next = pendingChange();
    if (!next) {
      navigate(detailsPath);
      return;
    }
    change.mutate(next, {
      onSuccess: () => {
        flash.reportSuccess(
          `The secondary addresses of NAT gateway ${natGateway.natGatewayId} were updated.`,
        );
        navigate(detailsPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update the secondary addresses'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={change.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Table
            items={current.filter((address) => !removedKeys.includes(addressKey(address)))}
            trackBy={addressKey}
            header={<Header variant="h2">Secondary IPv4 addresses</Header>}
            columnDefinitions={[
              {
                id: 'privateIp',
                header: 'Private IPv4 address',
                cell: (address) => formatValue(address.privateIp),
                isRowHeader: true,
              },
              {
                id: 'publicIp',
                header: 'Public IPv4 address',
                cell: (address) => formatValue(address.publicIp),
              },
              {
                id: 'status',
                header: 'Status',
                cell: (address) => <VpcStateIndicator state={address.status} />,
              },
              {
                id: 'remove',
                header: 'Remove',
                cell: (address) => (
                  <Button
                    variant="inline-link"
                    formAction="none"
                    ariaLabel={`Remove ${address.publicIp ?? address.privateIp ?? ''}`}
                    disabled={isAddressChanging(address.status)}
                    onClick={() => setRemovedKeys([...removedKeys, addressKey(address)])}
                  >
                    Remove
                  </Button>
                ),
              },
            ]}
            empty={
              <EmptyState
                title="No secondary IPv4 addresses"
                description="This NAT gateway keeps only its primary address."
              />
            }
          />
          {removed.length > 0 && (
            <Container header={<Header variant="h2">Removal</Header>}>
              <FormField
                label={
                  <>
                    Maximum drain duration - <i>optional</i>
                  </>
                }
                description="How many seconds existing connections can go on before the address is released. The default is 350 seconds."
                errorText={hasSubmitted && drain === null ? DRAIN_ERROR : undefined}
              >
                <Input
                  value={drainSeconds}
                  ariaLabel="Maximum drain duration"
                  inputMode="numeric"
                  placeholder="350"
                  onChange={({ detail }) => setDrainSeconds(detail.value)}
                />
              </FormField>
            </Container>
          )}
          <Container header={<Header variant="h2">Add a secondary address</Header>}>
            <SpaceBetween size="m">
              {blocker && <Alert type="info">{blocker}</Alert>}
              {!blocker && isPublic && (
                <ElasticIpField
                  controlId="nat-gateway-new-elastic-ip"
                  label="Elastic IP allocation ID"
                  isOptional
                  selectedAllocationId={allocationId}
                  onChange={setAllocationId}
                />
              )}
              {!blocker && !isPublic && (
                <FormField label="Private IPv4 address">
                  <RadioGroup
                    value={privateAddition}
                    ariaLabel="Private IPv4 address"
                    items={[...PRIVATE_ADDITIONS]}
                    onChange={({ detail }) => setPrivateAddition(detail.value as PrivateAddition)}
                  />
                </FormField>
              )}
              {!blocker && !isPublic && privateAddition === 'custom' && (
                <FormField
                  label="New private IPv4 address"
                  errorText={hasSubmitted ? privateIpError : undefined}
                >
                  <Input
                    value={privateIp}
                    placeholder="10.0.0.10"
                    onChange={({ detail }) => setPrivateIp(detail.value)}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditSecondaryAddressesPage() {
  const { natGatewayId = '' } = useParams();
  const natGateway = useNatGateway(natGatewayId);
  return (
    <ResourceDetailLayout
      id={natGatewayId}
      heading={`${EDIT_SECONDARY_TITLE} (${natGatewayId})`}
      resourceType="NAT gateway"
      query={natGateway}
      listHref={natGatewayPaths.list}
      listTitle="NAT gateways"
    >
      {(gateway) => <SecondaryAddressesForm natGateway={gateway} />}
    </ResourceDetailLayout>
  );
}
