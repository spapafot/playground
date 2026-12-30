import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { vpcPaths } from '../../vpc/vpc-paths';
import { lookupStatusProps } from '../components/network-select-status';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { SubnetSelect, toSubnetOption } from '../components/SubnetSelect';
import { VpcSelect } from '../components/VpcSelect';
import type { ImageSummary } from '../images/images-types';
import type { InstanceTypeSummary, SubnetSummary } from '../shared/ec2-shared-types';
import { useAvailabilityZones, useSubnets, useVpcs } from '../shared/network-queries';
import { CompareRulesModal } from './CompareRulesModal';
import {
  ANYWHERE_CIDR,
  opensToAnywhere,
  remoteAccessOf,
  usesExistingInterface,
  type FirewallChoice,
  type RemoteAccessSource,
} from './launch-draft';
import {
  booleanValue,
  chosenValue,
  DONT_INCLUDE_LABEL,
  ENABLE_OPTIONS,
  selectedOptionOf,
  toBoolean,
  withDontInclude,
  type LaunchSectionProps,
} from './launch-fields';
import { newInterface, type NetworkInterfaceDraft } from './launch-interfaces';
import { AdvancedNetworkFields } from './NetworkInterfaceFields';
import { leftOutAddresses } from './source-settings';
import { useOpenOnError } from '../../../components/use-open-on-error';

const FIREWALL_COLUMNS = 2;
const NO_PREFERENCE_TEXT = 'No preference (Default subnet in any availability zone)';
const NOT_APPLICABLE_FOR_AUTO_SCALING = 'Not applicable for EC2 Auto Scaling';
const INTERFACES_LOCKED_TEXT =
  'The launch template sets security groups without a network interface. A launch from it cannot set up network interfaces or the public IP.';
const REMOTE_ACCESS_SOURCE_OPTIONS: SelectProps.Option[] = [
  { value: 'anywhere', label: 'Anywhere', description: ANYWHERE_CIDR },
  { value: 'custom', label: 'Custom' },
];

interface NetworkSectionProps extends LaunchSectionProps {
  /** The chosen AMI: Windows takes RDP connections, the others SSH. */
  image: ImageSummary | undefined;
  /** launch-wizard-<n>, the lowest free number in the VPC. */
  wizardGroupName: string;
  /** The VPC the groups belong to: the chosen one, the subnet's or the default VPC. */
  vpcId: string | undefined;
  /** The subnet of the first network interface; null while it is open. */
  primarySubnetId: string | null;
  /** The zone of the chosen subnet, which every other interface must be in. */
  subnetZone: string | null;
  instanceType: InstanceTypeSummary | undefined;
  /** The launch template has security groups without a network interface. */
  interfacesLocked?: boolean;
  autoScalingGuidance?: boolean;
}

/** The console's "Create new subnet": the VPC form in a new tab, then a refresh. */
function CreateSubnetControls({
  vpcId,
  onRefresh,
}: {
  vpcId: string | undefined;
  onRefresh: () => void;
}) {
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Button iconName="refresh" ariaLabel="Refresh Subnet" formAction="none" onClick={onRefresh} />
      <Link href={vpcPaths.createSubnet(vpcId)} external>
        Create new subnet
      </Link>
    </SpaceBetween>
  );
}

function AdvancedNetworkSettings(props: NetworkSectionProps) {
  const { mode, draft, onChange, errors, vpcId, subnetZone, instanceType } = props;
  return (
    <AdvancedNetworkFields
      mode={mode}
      draft={draft}
      onChange={onChange}
      errors={errors}
      vpcId={vpcId}
      availabilityZone={subnetZone}
      instanceType={instanceType}
      lockedText={props.interfacesLocked ? INTERFACES_LOCKED_TEXT : undefined}
    />
  );
}

function FirewallFields({
  mode,
  draft,
  onChange,
  errors,
  wizardGroupName,
  vpcId,
  image,
}: NetworkSectionProps) {
  const { protocol } = remoteAccessOf(image);
  const [isWarningDismissed, setIsWarningDismissed] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const { wizardRules } = draft;
  const firewallItems = [
    { value: 'create', label: 'Create security group' },
    { value: 'existing', label: 'Select existing security group' },
  ];
  const updateRules = (changes: Partial<typeof wizardRules>) =>
    onChange({ wizardRules: { ...wizardRules, ...changes } });

  return (
    <SpaceBetween size="l">
      <FormField
        label="Firewall (security groups)"
        info={<InfoLink topic="Firewall (security groups)" />}
        description="A security group is a set of firewall rules that control the traffic for your instance. Add rules to allow specific traffic to reach your instance."
        stretch
      >
        <Tiles
          ariaLabel="security group tiles"
          columns={FIREWALL_COLUMNS}
          value={draft.firewall}
          items={mode === 'template' ? [...firewallItems].reverse() : firewallItems}
          onChange={({ detail }) => onChange({ firewall: detail.value as FirewallChoice })}
        />
      </FormField>
      {draft.firewall === 'existing' ? (
        <FormField
          label={mode === 'launch' ? 'Common security groups' : 'Security groups'}
          info={<InfoLink topic="Security groups" />}
          controlId="launch-security-groups"
          errorText={errors.securityGroupIds}
          secondaryControl={
            <Button
              formAction="none"
              disabled={draft.securityGroupIds.length === 0}
              onClick={() => setIsComparing(true)}
            >
              Compare security group rules
            </Button>
          }
          stretch
        >
          <SecurityGroupMultiselect
            controlId="launch-security-groups"
            vpcId={vpcId}
            includeAssociated
            selectedGroupIds={draft.securityGroupIds}
            invalid={Boolean(errors.securityGroupIds)}
            onChange={(securityGroupIds) => onChange({ securityGroupIds })}
          />
        </FormField>
      ) : (
        <SpaceBetween size="m">
          <Box>
            We&apos;ll create a new security group called &apos;<b>{wizardGroupName}</b>&apos; with
            the following rules:
          </Box>
          <SpaceBetween direction="horizontal" size="l">
            <Checkbox
              checked={wizardRules.allowRemoteAccess}
              description="Helps you connect to your instance"
              onChange={({ detail }) => updateRules({ allowRemoteAccess: detail.checked })}
            >
              Allow {protocol} traffic from
            </Checkbox>
            <Select
              ariaLabel={`Allow ${protocol} traffic from`}
              disabled={!wizardRules.allowRemoteAccess}
              options={REMOTE_ACCESS_SOURCE_OPTIONS}
              selectedOption={
                REMOTE_ACCESS_SOURCE_OPTIONS.find(
                  (option) => option.value === wizardRules.remoteAccessSource,
                ) ?? null
              }
              onChange={({ detail }) =>
                updateRules({
                  remoteAccessSource: detail.selectedOption.value as RemoteAccessSource,
                })
              }
            />
            {wizardRules.allowRemoteAccess && wizardRules.remoteAccessSource === 'custom' && (
              <FormField errorText={errors.remoteAccessCidr} controlId="launch-remote-access-cidr">
                <Input
                  controlId="launch-remote-access-cidr"
                  ariaLabel={`${protocol} source CIDR block`}
                  placeholder="203.0.113.0/24"
                  value={wizardRules.remoteAccessCidr}
                  invalid={Boolean(errors.remoteAccessCidr)}
                  onChange={({ detail }) => updateRules({ remoteAccessCidr: detail.value })}
                />
              </FormField>
            )}
          </SpaceBetween>
          <Checkbox
            checked={wizardRules.allowHttps}
            description="To set up an endpoint, for example when creating a web server"
            onChange={({ detail }) => updateRules({ allowHttps: detail.checked })}
          >
            Allow HTTPS traffic from the internet
          </Checkbox>
          <Checkbox
            checked={wizardRules.allowHttp}
            description="To set up an endpoint, for example when creating a web server"
            onChange={({ detail }) => updateRules({ allowHttp: detail.checked })}
          >
            Allow HTTP traffic from the internet
          </Checkbox>
          {opensToAnywhere(wizardRules) && !isWarningDismissed && (
            <Alert
              type="warning"
              dismissible
              dismissAriaLabel="Dismiss security group rule warning"
              onDismiss={() => setIsWarningDismissed(true)}
            >
              Rules with source of 0.0.0.0/0 allow all IP addresses to access your instance. We
              recommend setting security group rules to allow access from known IP addresses only.
            </Alert>
          )}
        </SpaceBetween>
      )}
      {isComparing && (
        <CompareRulesModal
          groupIds={draft.securityGroupIds}
          onDismiss={() => setIsComparing(false)}
        />
      )}
    </SpaceBetween>
  );
}

/** Takes the place of the fields that an existing primary interface makes meaningless. */
function ExistingInterfaceNote({ networkInterfaceId }: { networkInterfaceId: string | null }) {
  return (
    <Box color="text-body-secondary">
      The subnet, the security groups and the addresses are those of {networkInterfaceId}, which is
      network interface 1.
    </Box>
  );
}

function subnetLabel(subnetId: string | null): string {
  return subnetId ?? NO_PREFERENCE_TEXT;
}

/** A subnet of another zone or VPC would not fit the new choice. */
function withoutSubnet(item: NetworkInterfaceDraft): NetworkInterfaceDraft {
  return { ...item, subnetId: null };
}

function withoutPlace(item: NetworkInterfaceDraft): NetworkInterfaceDraft {
  return { ...item, networkInterfaceId: null, subnetId: null, securityGroupIds: [] };
}

function publicIpDefault(subnet: SubnetSummary | undefined): boolean {
  // Default subnets map a public IP on launch, which is what "No preference" lands in
  return subnet?.mapPublicIpOnLaunch ?? true;
}

function LaunchNetworkFields(props: NetworkSectionProps & { isEditing: boolean }) {
  const { draft, onChange, errors, isEditing, interfacesLocked } = props;
  const subnets = useSubnets(draft.vpcId ?? undefined);
  const subnet = subnets.data?.find((item) => item.subnetId === draft.subnetId);
  const hasSeveralInterfaces = draft.interfaces.length > 1;
  const autoAssign = hasSeveralInterfaces
    ? false
    : (draft.autoAssignPublicIp ?? publicIpDefault(subnet));
  const existingInterfaceNote = usesExistingInterface(draft) && (
    <ExistingInterfaceNote networkInterfaceId={draft.interfaces[0]?.networkInterfaceId ?? null} />
  );

  if (!isEditing && existingInterfaceNote) return existingInterfaceNote;
  if (!isEditing) {
    return (
      <SpaceBetween size="l">
        <ColumnLayout columns={1}>
          <FormField label="Network" info={<InfoLink topic="Network" />}>
            <Box>{draft.vpcId ?? '-'}</Box>
          </FormField>
          <FormField label="Subnet" info={<InfoLink topic="Subnet" />} errorText={errors.subnetId}>
            <Box>{subnetLabel(draft.subnetId)}</Box>
          </FormField>
          <FormField
            label="Auto-assign public IP"
            info={<InfoLink topic="Auto-assign public IP" />}
          >
            <Box>{autoAssign ? 'Enable' : 'Disable'}</Box>
          </FormField>
          {draft.interfaces.length > 0 && (
            <FormField label="Network interfaces">
              <Box>{draft.interfaces.length} configured</Box>
            </FormField>
          )}
        </ColumnLayout>
        <FirewallFields {...props} />
      </SpaceBetween>
    );
  }

  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <>
            VPC - <i>required</i>
          </>
        }
        info={<InfoLink topic="VPC" />}
        controlId="launch-vpc"
        stretch
      >
        <VpcSelect
          controlId="launch-vpc"
          selectedVpcId={draft.vpcId}
          selectDefault
          onChange={(vpcId) =>
            onChange({
              vpcId,
              subnetId: null,
              securityGroupIds: [],
              interfaces: draft.interfaces.map(withoutPlace),
            })
          }
        />
      </FormField>
      {existingInterfaceNote || (
        <SpaceBetween size="l">
          <FormField
            label="Subnet"
            info={<InfoLink topic="Subnet" />}
            controlId="launch-subnet"
            errorText={errors.subnetId}
            secondaryControl={
              <CreateSubnetControls
                vpcId={draft.vpcId ?? undefined}
                onRefresh={() => void subnets.refetch()}
              />
            }
            stretch
          >
            <SubnetSelect
              controlId="launch-subnet"
              vpcId={draft.vpcId ?? undefined}
              allowNoPreference
              selectedSubnetId={draft.subnetId}
              invalid={Boolean(errors.subnetId)}
              onChange={(subnetId) =>
                onChange({ subnetId, interfaces: draft.interfaces.map(withoutSubnet) })
              }
            />
          </FormField>
          <FormField
            label="Auto-assign public IP"
            info={<InfoLink topic="Auto-assign public IP" />}
            controlId="launch-public-ip"
            constraintText={
              hasSeveralInterfaces
                ? 'An instance with several network interfaces gets no public IP at launch.'
                : undefined
            }
          >
            <Select
              controlId="launch-public-ip"
              disabled={hasSeveralInterfaces || interfacesLocked}
              options={ENABLE_OPTIONS}
              selectedOption={selectedOptionOf(ENABLE_OPTIONS, booleanValue(autoAssign))}
              onChange={({ detail }) =>
                onChange({ autoAssignPublicIp: toBoolean(chosenValue(detail.selectedOption)) })
              }
            />
          </FormField>
          <FirewallFields {...props} />
        </SpaceBetween>
      )}
      <AdvancedNetworkSettings {...props} />
    </SpaceBetween>
  );
}

function TemplateNetworkFields(props: NetworkSectionProps) {
  const { mode, draft, onChange, errors, vpcId, autoScalingGuidance } = props;
  const subnets = useSubnets();
  const zones = useAvailabilityZones();
  const subnetOptions = withDontInclude(mode, (subnets.data ?? []).map(toSubnetOption));
  const zoneOptions = withDontInclude(
    mode,
    (zones.data ?? []).map((zone) => ({
      value: zone.zoneName,
      label: zone.zoneName,
      tags: zone.zoneId ? [zone.zoneId] : undefined,
    })),
  );

  return (
    <SpaceBetween size="l">
      <FormField
        label="Subnet"
        info={<InfoLink topic="Subnet" />}
        controlId="template-subnet"
        constraintText="When you specify a subnet, a network interface is automatically added to your template."
        errorText={errors.subnetId}
        secondaryControl={
          <CreateSubnetControls vpcId={vpcId} onRefresh={() => void subnets.refetch()} />
        }
        stretch
      >
        <Select
          controlId="template-subnet"
          placeholder={DONT_INCLUDE_LABEL}
          filteringType="auto"
          options={subnetOptions}
          selectedOption={selectedOptionOf(subnetOptions, draft.subnetId)}
          invalid={Boolean(errors.subnetId)}
          onChange={({ detail }) => {
            const subnetId = chosenValue(detail.selectedOption);
            const interfaces = draft.interfaces.map(withoutSubnet);
            onChange({
              subnetId,
              availabilityZone: subnetId ? null : draft.availabilityZone,
              interfaces: subnetId && interfaces.length === 0 ? [newInterface(null)] : interfaces,
            });
          }}
          {...lookupStatusProps(subnets, 'Loading subnets')}
        />
      </FormField>
      <FormField
        label="Availability Zone"
        info={<InfoLink topic="Availability Zone" />}
        controlId="template-zone"
        constraintText={autoScalingGuidance ? NOT_APPLICABLE_FOR_AUTO_SCALING : undefined}
        errorText={errors.availabilityZone}
        stretch
      >
        <Select
          controlId="template-zone"
          placeholder={DONT_INCLUDE_LABEL}
          disabled={draft.subnetId !== null}
          options={zoneOptions}
          selectedOption={selectedOptionOf(zoneOptions, draft.availabilityZone)}
          invalid={Boolean(errors.availabilityZone)}
          onChange={({ detail }) =>
            onChange({ availabilityZone: chosenValue(detail.selectedOption) })
          }
          {...lookupStatusProps(zones, 'Loading Availability Zones')}
        />
      </FormField>
      {usesExistingInterface(draft) ? (
        <ExistingInterfaceNote
          networkInterfaceId={draft.interfaces[0]?.networkInterfaceId ?? null}
        />
      ) : (
        <FirewallFields {...props} />
      )}
      <AdvancedNetworkSettings {...props} />
    </SpaceBetween>
  );
}

/** "Network settings": the captured read-only view with Edit, or the template's fields. */
export function NetworkSection(props: NetworkSectionProps) {
  const { mode, draft, onChange, errors } = props;
  // An error of a hidden field must be visible, so it opens the edit view
  const [isEditing, setIsEditing] = useOpenOnError(
    Boolean(errors.subnetId ?? errors.interfaces ?? errors.interfaceLimit),
  );
  const vpcs = useVpcs();
  const defaultVpcId = vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId;

  // The read-only view names the VPC, so the default VPC is chosen before Edit is opened
  useEffect(() => {
    if (mode === 'launch' && draft.vpcId === null && defaultVpcId)
      onChange({ vpcId: defaultVpcId });
  }, [mode, draft.vpcId, defaultVpcId, onChange]);

  const leftOut = leftOutAddresses(draft, props.primarySubnetId);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Network settings" />}
          actions={
            mode === 'launch' && (
              <Button formAction="none" onClick={() => setIsEditing(!isEditing)}>
                {isEditing ? 'Cancel' : 'Edit'}
              </Button>
            )
          }
        >
          Network settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        {leftOut.length > 0 && (
          <Alert type="info">
            Your changes leave out addresses that the source lists: {leftOut.join('; ')}. They
            belong to the subnet or the network interface that you replaced.
          </Alert>
        )}
        {mode === 'launch' ? (
          <LaunchNetworkFields {...props} isEditing={isEditing} />
        ) : (
          <TemplateNetworkFields {...props} />
        )}
      </SpaceBetween>
    </Container>
  );
}
