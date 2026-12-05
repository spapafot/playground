import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../components/network-select-status';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { SubnetSelect, toSubnetOption } from '../components/SubnetSelect';
import { VpcSelect } from '../components/VpcSelect';
import type { SubnetSummary } from '../shared/ec2-shared-types';
import { useAvailabilityZones, useSubnets, useVpcs } from '../shared/network-queries';
import {
  ANYWHERE_CIDR,
  opensToAnywhere,
  type FirewallChoice,
  type SshSource,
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

const FIREWALL_COLUMNS = 2;
const NO_PREFERENCE_TEXT = 'No preference (Default subnet in any availability zone)';
const NOT_APPLICABLE_FOR_AUTO_SCALING = 'Not applicable for EC2 Auto Scaling';
const SSH_SOURCE_OPTIONS: SelectProps.Option[] = [
  { value: 'anywhere', label: 'Anywhere', description: ANYWHERE_CIDR },
  { value: 'custom', label: 'Custom' },
];

interface NetworkSectionProps extends LaunchSectionProps {
  /** launch-wizard-<n>, the lowest free number in the VPC. */
  wizardGroupName: string;
  /** The VPC the groups belong to: the chosen one, the subnet's or the default VPC. */
  vpcId: string | undefined;
  autoScalingGuidance?: boolean;
}

function FirewallFields({
  mode,
  draft,
  onChange,
  errors,
  wizardGroupName,
  vpcId,
}: NetworkSectionProps) {
  const [isWarningDismissed, setIsWarningDismissed] = useState(false);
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
          stretch
        >
          <SecurityGroupMultiselect
            controlId="launch-security-groups"
            vpcId={vpcId}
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
              checked={wizardRules.allowSsh}
              description="Helps you connect to your instance"
              onChange={({ detail }) => updateRules({ allowSsh: detail.checked })}
            >
              Allow SSH traffic from
            </Checkbox>
            <Select
              ariaLabel="Allow SSH traffic from"
              disabled={!wizardRules.allowSsh}
              options={SSH_SOURCE_OPTIONS}
              selectedOption={
                SSH_SOURCE_OPTIONS.find((option) => option.value === wizardRules.sshSource) ?? null
              }
              onChange={({ detail }) =>
                updateRules({ sshSource: detail.selectedOption.value as SshSource })
              }
            />
            {wizardRules.allowSsh && wizardRules.sshSource === 'custom' && (
              <FormField errorText={errors.sshCidr} controlId="launch-ssh-cidr">
                <Input
                  controlId="launch-ssh-cidr"
                  ariaLabel="SSH source CIDR block"
                  placeholder="203.0.113.0/24"
                  value={wizardRules.sshCidr}
                  invalid={Boolean(errors.sshCidr)}
                  onChange={({ detail }) => updateRules({ sshCidr: detail.value })}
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
    </SpaceBetween>
  );
}

function subnetLabel(subnetId: string | null): string {
  return subnetId ?? NO_PREFERENCE_TEXT;
}

function publicIpDefault(subnet: SubnetSummary | undefined): boolean {
  // Default subnets map a public IP on launch, which is what "No preference" lands in
  return subnet?.mapPublicIpOnLaunch ?? true;
}

function LaunchNetworkFields(props: NetworkSectionProps & { isEditing: boolean }) {
  const { draft, onChange, errors, isEditing } = props;
  const subnets = useSubnets(draft.vpcId ?? undefined);
  const subnet = subnets.data?.find((item) => item.subnetId === draft.subnetId);
  const autoAssign = draft.autoAssignPublicIp ?? publicIpDefault(subnet);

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
          onChange={(vpcId) => onChange({ vpcId, subnetId: null, securityGroupIds: [] })}
        />
      </FormField>
      <FormField
        label="Subnet"
        info={<InfoLink topic="Subnet" />}
        controlId="launch-subnet"
        errorText={errors.subnetId}
        stretch
      >
        <SubnetSelect
          controlId="launch-subnet"
          vpcId={draft.vpcId ?? undefined}
          allowNoPreference
          selectedSubnetId={draft.subnetId}
          invalid={Boolean(errors.subnetId)}
          onChange={(subnetId) => onChange({ subnetId })}
        />
      </FormField>
      <FormField
        label="Auto-assign public IP"
        info={<InfoLink topic="Auto-assign public IP" />}
        controlId="launch-public-ip"
      >
        <Select
          controlId="launch-public-ip"
          options={ENABLE_OPTIONS}
          selectedOption={selectedOptionOf(ENABLE_OPTIONS, booleanValue(autoAssign))}
          onChange={({ detail }) =>
            onChange({ autoAssignPublicIp: toBoolean(chosenValue(detail.selectedOption)) })
          }
        />
      </FormField>
      <FirewallFields {...props} />
    </SpaceBetween>
  );
}

function TemplateNetworkFields(props: NetworkSectionProps) {
  const { mode, draft, onChange, errors, autoScalingGuidance } = props;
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
            onChange({ subnetId, availabilityZone: subnetId ? null : draft.availabilityZone });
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
      <FirewallFields {...props} />
    </SpaceBetween>
  );
}

/** "Network settings": the captured read-only view with Edit, or the template's fields. */
export function NetworkSection(props: NetworkSectionProps) {
  const { mode, draft, onChange, errors } = props;
  const [isEditing, setIsEditing] = useState(false);
  const vpcs = useVpcs();
  const defaultVpcId = vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId;

  // The read-only view names the VPC, so the default VPC is chosen before Edit is opened
  useEffect(() => {
    if (mode === 'launch' && draft.vpcId === null && defaultVpcId)
      onChange({ vpcId: defaultVpcId });
  }, [mode, draft.vpcId, defaultVpcId, onChange]);

  // A subnet error must be visible, so it opens the edit view
  const showEditor = isEditing || Boolean(errors.subnetId);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Network settings" />}
          actions={
            mode === 'launch' && (
              <Button formAction="none" onClick={() => setIsEditing(!showEditor)}>
                {showEditor ? 'Cancel' : 'Edit'}
              </Button>
            )
          }
        >
          Network settings
        </Header>
      }
    >
      {mode === 'launch' ? (
        <LaunchNetworkFields {...props} isEditing={showEditor} />
      ) : (
        <TemplateNetworkFields {...props} />
      )}
    </Container>
  );
}
