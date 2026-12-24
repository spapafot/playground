import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { SubnetSelect } from '../components/SubnetSelect';
import { ec2Paths } from '../ec2-paths';
import type { SecurityGroupOption } from '../shared/ec2-shared-types';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useSecurityGroupOptions, useSubnets } from '../shared/network-queries';
import {
  idleTimeoutChange,
  idleTimeoutErrors,
  toIdleTimeoutDraft,
  type IdleTimeoutDraft,
} from './idle-timeout-drafts';
import { IdleTimeoutFields } from './IdleTimeoutFields';
import { useCreateNetworkInterface } from './network-interfaces-queries';
import type { CreatableInterfaceType, IdleTimeouts } from './network-interface-types';
import {
  EMPTY_PREFIX_DRAFT,
  hasPrefixErrors,
  prefixErrors,
  toPrefixAssignment,
  type PrefixDraft,
} from './prefix-drafts';
import { PrefixDelegationField } from './PrefixDelegationField';

const MAX_DESCRIPTION_LENGTH = 255;
const MAX_SECURITY_GROUPS = 5;
const GROUPS_PAGE_SIZE = 10;
const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const MAX_OCTET = 255;
/** A new network interface starts with the defaults. */
const UNSET_IDLE_TIMEOUTS: IdleTimeouts = { tcpEstablished: null, udpStream: null, udp: null };

const INTERFACE_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'interface', label: 'ENA' },
  { value: 'efa', label: 'EFA with ENA' },
  { value: 'efa-only', label: 'EFA-only' },
];

type AddressMode = 'auto' | 'custom';

function validateIpv4(address: string): string | undefined {
  const match = IPV4_PATTERN.exec(address.trim());
  if (!match || match.slice(1).some((octet) => Number(octet) > MAX_OCTET)) {
    return 'Enter a valid IPv4 address, such as 172.31.0.10.';
  }
  return undefined;
}

interface SecurityGroupsTableProps {
  vpcId: string;
  selectedGroupIds: readonly string[];
  onChange: (groupIds: string[]) => void;
}

/** "Security groups (selected/total)": the chosen subnet's VPC groups. */
function SecurityGroupsTable({ vpcId, selectedGroupIds, onChange }: SecurityGroupsTableProps) {
  const groups = useSecurityGroupOptions(vpcId, { includeAssociated: true });
  const items = groups.data ?? [];
  const collection = useCollection(items, {
    filtering: {
      empty: (
        <EmptyState title="No security groups" description="This VPC has no security groups." />
      ),
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    pagination: { pageSize: GROUPS_PAGE_SIZE },
    selection: { trackBy: 'groupId' },
  });
  const selectedItems = items.filter((group) => selectedGroupIds.includes(group.groupId));

  return (
    <Table<SecurityGroupOption>
      {...collection.collectionProps}
      items={collection.items}
      selectionType="multi"
      trackBy="groupId"
      selectedItems={selectedItems}
      onSelectionChange={({ detail }) =>
        onChange(detail.selectedItems.map((group) => group.groupId))
      }
      loading={groups.isPending}
      loadingText="Loading security groups"
      ariaLabels={{
        selectionGroupLabel: 'Security group selection',
        allItemsSelectionLabel: () => 'Select all Security Groups',
        itemSelectionLabel: (_selection, group) => group.groupName,
      }}
      columnDefinitions={[
        { id: 'groupId', header: 'Group ID', cell: (group) => group.groupId, isRowHeader: true },
        { id: 'groupName', header: 'Group name', cell: (group) => group.groupName },
        { id: 'description', header: 'Description', cell: (group) => group.description },
      ]}
      header={
        <Header
          counter={`(${selectedItems.length}/${items.length})`}
          info={<InfoLink topic="Security groups" />}
          description={
            selectedItems.length > MAX_SECURITY_GROUPS
              ? `Choose up to ${MAX_SECURITY_GROUPS} security groups.`
              : undefined
          }
        >
          Security groups
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder="Find security groups"
          filteringAriaLabel="Filter security groups"
        />
      }
      pagination={<Pagination {...collection.paginationProps} />}
    />
  );
}

export function CreateNetworkInterfacePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const subnets = useSubnets();
  const createInterface = useCreateNetworkInterface();
  const [description, setDescription] = useState('');
  const [subnetId, setSubnetId] = useState<string | null>(null);
  const [interfaceType, setInterfaceType] = useState<CreatableInterfaceType>('interface');
  const [addressMode, setAddressMode] = useState<AddressMode>('auto');
  const [privateIpAddress, setPrivateIpAddress] = useState('');
  const [ipv4Prefixes, setIpv4Prefixes] = useState<PrefixDraft>(EMPTY_PREFIX_DRAFT);
  const [ipv6Prefixes, setIpv6Prefixes] = useState<PrefixDraft>(EMPTY_PREFIX_DRAFT);
  const [idleTimeouts, setIdleTimeouts] = useState<IdleTimeoutDraft>(() =>
    toIdleTimeoutDraft(UNSET_IDLE_TIMEOUTS),
  );
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const subnet = subnets.data?.find((candidate) => candidate.subnetId === subnetId);
  const vpcId = subnet?.vpcId ?? undefined;
  const tagErrors = validateEc2Tags(tags);
  const errors = {
    description:
      description.length > MAX_DESCRIPTION_LENGTH
        ? 'Descriptions can have up to 255 characters.'
        : undefined,
    subnet: subnetId ? undefined : 'Select a subnet.',
    privateIpAddress: addressMode === 'custom' ? validateIpv4(privateIpAddress) : undefined,
    groups:
      groupIds.length > MAX_SECURITY_GROUPS
        ? `Choose up to ${MAX_SECURITY_GROUPS} security groups.`
        : undefined,
  };

  const ipv4PrefixErrors = prefixErrors('IPv4', ipv4Prefixes);
  const ipv6PrefixErrors = prefixErrors('IPv6', ipv6Prefixes);
  const timeoutErrors = idleTimeoutErrors(idleTimeouts);
  const hasAdvancedErrors =
    hasPrefixErrors(ipv4PrefixErrors) ||
    hasPrefixErrors(ipv6PrefixErrors) ||
    Object.keys(timeoutErrors).length > 0;

  function changeSubnet(nextSubnetId: string | null): void {
    setSubnetId(nextSubnetId);
    // Another subnet may have no IPv6 range
    setIpv6Prefixes(EMPTY_PREFIX_DRAFT);
    // Groups belong to a VPC; a subnet of another VPC cannot use them
    setGroupIds([]);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAdvancedErrors) {
      setIsAdvancedOpen(true);
      return;
    }
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean) || !subnetId) return;
    createInterface.mutate(
      {
        subnetId,
        description: description || undefined,
        interfaceType,
        privateIpAddress: addressMode === 'custom' ? privateIpAddress.trim() : undefined,
        ipv4Prefixes: toPrefixAssignment(ipv4Prefixes),
        ipv6Prefixes: toPrefixAssignment(ipv6Prefixes),
        idleTimeouts: idleTimeoutChange(idleTimeouts, UNSET_IDLE_TIMEOUTS),
        groupIds,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ networkInterfaceId }) => {
          notify({
            type: 'success',
            content: `Successfully created network interface ${networkInterfaceId}`,
          });
          navigate(ec2Paths.networkInterface(networkInterfaceId));
        },
        onError: (error) => reportError(error, 'Failed to create network interface'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="An elastic network interface is a logical networking component in a VPC that represents a virtual network card."
          >
            Create network interface
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create network interface"
            isSubmitting={createInterface.isPending}
            onCancel={() => navigate(ec2Paths.networkInterfaces)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Details" />}>
                Details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                controlId="network-interface-description"
                description="A descriptive name for the network interface."
                errorText={hasSubmitted ? errors.description : undefined}
              >
                <Input
                  controlId="network-interface-description"
                  value={description}
                  placeholder="Description of your network interface"
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Subnet"
                controlId="network-interface-subnet"
                description="The subnet in which to create the network interface."
                errorText={hasSubmitted ? errors.subnet : undefined}
              >
                <SubnetSelect
                  controlId="network-interface-subnet"
                  selectedSubnetId={subnetId}
                  invalid={hasSubmitted && Boolean(errors.subnet)}
                  onChange={changeSubnet}
                />
              </FormField>
              <FormField
                label="Interface type"
                controlId="network-interface-type"
                info={<InfoLink topic="Interface type" />}
              >
                <Select
                  controlId="network-interface-type"
                  options={INTERFACE_TYPE_OPTIONS}
                  selectedOption={
                    INTERFACE_TYPE_OPTIONS.find((option) => option.value === interfaceType) ?? null
                  }
                  onChange={({ detail }) =>
                    setInterfaceType(detail.selectedOption.value as CreatableInterfaceType)
                  }
                />
              </FormField>
              <FormField
                label="Private IPv4 address"
                description="The private IPv4 address to assign to the network interface."
              >
                <RadioGroup
                  ariaLabel="Private IPv4 address"
                  value={addressMode}
                  items={[
                    { value: 'auto', label: 'Auto-assign' },
                    { value: 'custom', label: 'Custom' },
                  ]}
                  onChange={({ detail }) => setAddressMode(detail.value as AddressMode)}
                />
              </FormField>
              {addressMode === 'custom' && (
                <FormField
                  label="IPv4 address"
                  controlId="network-interface-ip"
                  errorText={hasSubmitted ? errors.privateIpAddress : undefined}
                >
                  <Input
                    controlId="network-interface-ip"
                    value={privateIpAddress}
                    placeholder="172.31.0.10"
                    onChange={({ detail }) => setPrivateIpAddress(detail.value)}
                  />
                </FormField>
              )}
              <ExpandableSection
                headerText="Advanced settings"
                headerDescription="You can optionally set the IP prefix delegation"
                expanded={isAdvancedOpen}
                onChange={({ detail }) => setIsAdvancedOpen(detail.expanded)}
              >
                <SpaceBetween size="l">
                  <PrefixDelegationField
                    family="IPv4"
                    draft={ipv4Prefixes}
                    errors={hasSubmitted ? ipv4PrefixErrors : undefined}
                    onChange={setIpv4Prefixes}
                  />
                  {subnet?.ipv6CidrBlock && (
                    <PrefixDelegationField
                      family="IPv6"
                      draft={ipv6Prefixes}
                      errors={hasSubmitted ? ipv6PrefixErrors : undefined}
                      onChange={setIpv6Prefixes}
                    />
                  )}
                  <SpaceBetween size="xs">
                    <Box variant="awsui-key-label">
                      Idle connection tracking timeout{' '}
                      <InfoLink topic="Idle connection tracking timeout" />
                    </Box>
                    <Box color="text-body-secondary">
                      Specifies the idle timeout duration in seconds.
                    </Box>
                    <IdleTimeoutFields
                      draft={idleTimeouts}
                      errors={hasSubmitted ? timeoutErrors : {}}
                      onChange={setIdleTimeouts}
                    />
                  </SpaceBetween>
                </SpaceBetween>
              </ExpandableSection>
            </SpaceBetween>
          </Container>
          {/* The console shows the VPC's groups once a subnet is chosen */}
          {vpcId && (
            <SecurityGroupsTable vpcId={vpcId} selectedGroupIds={groupIds} onChange={setGroupIds} />
          )}
          <Container
            header={
              <Header
                variant="h2"
                description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
              >
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={hasSubmitted ? tagErrors : {}}
              additionalInfo={(remaining) => `You can add ${remaining} more tags`}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
