import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { useGoneSecurityGroupsWarning } from '../components/gone-security-groups';
import { OptionalLabel } from '../components/OptionalLabel';
import { LogGroupField } from '../components/LogGroupField';
import { ConnectHandlerField } from './ArnFields';
import {
  type DraftErrors,
  MAX_BANNER_LENGTH,
  SESSION_TIMEOUT_HOURS,
  type SettingsDraft,
  VPN_PORTS,
} from './client-vpn-form';

const VPC_CONTROL_ID = 'client-vpn-vpc';
const GROUPS_CONTROL_ID = 'client-vpn-security-groups';
const TIMEOUT_CONTROL_ID = 'client-vpn-session-timeout';
const TIMEOUT_OPTIONS = SESSION_TIMEOUT_HOURS.map((hours) => ({
  value: String(hours),
  label: String(hours),
}));

/** "fixed" while target networks use the VPC, "required" once the endpoint has one. */
export type VpcChoice = 'optional' | 'required' | 'fixed';

interface SectionProps {
  draft: SettingsDraft;
  errors: DraftErrors<SettingsDraft>;
  onChange: (changes: Partial<SettingsDraft>) => void;
}

function ConnectionLogContainer({ draft, errors, onChange }: SectionProps) {
  return (
    <Container header={<Header variant="h2">Connection logging</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={draft.logsConnections}
          description="Sends the time, user and result of every connection to CloudWatch Logs."
          onChange={({ detail }) => onChange({ logsConnections: detail.checked })}
        >
          Enable log details on client connections
        </Checkbox>
        {draft.logsConnections && (
          <LogGroupField
            label="CloudWatch Logs log group name"
            toValue={({ name }) => name}
            controlId="client-vpn-log-group"
            value={draft.logGroupName}
            errorText={errors.logGroupName}
            onChange={(logGroupName) => onChange({ logGroupName })}
          />
        )}
        {draft.logsConnections && (
          <FormField
            label={<OptionalLabel text="CloudWatch Logs log stream name" />}
            description="Client VPN creates a log stream when you leave it empty."
            errorText={errors.logStreamName}
          >
            <Input
              value={draft.logStreamName}
              onChange={({ detail }) => onChange({ logStreamName: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function ConnectHandlerContainer({ draft, errors, onChange }: SectionProps) {
  return (
    <Container header={<Header variant="h2">Client connect handler</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={draft.usesConnectHandler}
          description="Runs a function that allows or denies each new connection."
          onChange={({ detail }) => onChange({ usesConnectHandler: detail.checked })}
        >
          Enable client connect handler
        </Checkbox>
        {draft.usesConnectHandler && (
          <ConnectHandlerField
            controlId="client-vpn-connect-handler"
            value={draft.clientConnectHandlerArn}
            errorText={errors.clientConnectHandlerArn}
            onChange={(clientConnectHandlerArn) => onChange({ clientConnectHandlerArn })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function VpcFields({
  draft,
  errors,
  vpcChoice,
  onChange,
}: SectionProps & { vpcChoice: VpcChoice }) {
  const { vpcId } = draft;
  const goneWarning = useGoneSecurityGroupsWarning(vpcId ?? undefined, draft.securityGroupIds);
  // The groups belong to one VPC
  const changeVpc = (newVpcId: string | null) =>
    onChange({ vpcId: newVpcId, securityGroupIds: [] });
  return (
    <SpaceBetween size="l">
      {vpcChoice === 'fixed' ? (
        <FormField label="VPC ID" description="Disassociate the target networks to change the VPC.">
          {vpcId}
        </FormField>
      ) : (
        <FormField
          label={vpcChoice === 'optional' ? <OptionalLabel text="VPC ID" /> : 'VPC ID'}
          description="The VPC of the target networks. The first target network sets it when you choose none."
          controlId={VPC_CONTROL_ID}
          secondaryControl={
            vpcChoice === 'optional' && vpcId !== null ? (
              <Button formAction="none" onClick={() => changeVpc(null)}>
                Clear VPC
              </Button>
            ) : undefined
          }
        >
          <VpcSelect controlId={VPC_CONTROL_ID} selectedVpcId={vpcId} onChange={changeVpc} />
        </FormField>
      )}
      <FormField
        label={
          vpcChoice === 'optional' ? (
            <OptionalLabel text="Security group IDs" />
          ) : (
            'Security group IDs'
          )
        }
        description={
          vpcChoice === 'optional'
            ? "The groups that control the traffic of the clients to the VPC. The VPC's default group is used when you choose none."
            : 'The groups that control the traffic of the clients to the VPC.'
        }
        controlId={GROUPS_CONTROL_ID}
        errorText={errors.securityGroupIds}
        warningText={goneWarning}
      >
        <SecurityGroupMultiselect
          controlId={GROUPS_CONTROL_ID}
          vpcId={vpcId ?? undefined}
          selectedGroupIds={draft.securityGroupIds}
          disabled={vpcId === null}
          invalid={errors.securityGroupIds !== undefined}
          onChange={(securityGroupIds) => onChange({ securityGroupIds })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function SessionFields({ draft, errors, onChange }: SectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Session timeout hours"
        description="The longest time a client stays connected."
        controlId={TIMEOUT_CONTROL_ID}
      >
        <Select
          controlId={TIMEOUT_CONTROL_ID}
          options={TIMEOUT_OPTIONS}
          selectedOption={
            TIMEOUT_OPTIONS.find(({ value }) => value === String(draft.sessionTimeoutHours)) ?? null
          }
          onChange={({ detail }) =>
            onChange({ sessionTimeoutHours: Number(detail.selectedOption.value) })
          }
        />
      </FormField>
      <Checkbox
        checked={draft.disconnectOnSessionTimeout}
        description="Clients connect again by hand. When it is off, they reconnect by themselves."
        onChange={({ detail }) => onChange({ disconnectOnSessionTimeout: detail.checked })}
      >
        Disconnect on session timeout
      </Checkbox>
      <Checkbox
        checked={draft.showsLoginBanner}
        description="Shows a text in the AWS provided client when a session starts."
        onChange={({ detail }) => onChange({ showsLoginBanner: detail.checked })}
      >
        Enable client login banner
      </Checkbox>
      {draft.showsLoginBanner && (
        <FormField
          label="Client login banner text"
          constraintText={`${draft.loginBanner.trim().length}/${MAX_BANNER_LENGTH} characters`}
          errorText={errors.loginBanner}
        >
          <Textarea
            value={draft.loginBanner}
            onChange={({ detail }) => onChange({ loginBanner: detail.value })}
          />
        </FormField>
      )}
      <Checkbox
        checked={draft.clientRouteEnforcement}
        description="Restores the routes of the endpoint when something changes them on the client."
        onChange={({ detail }) => onChange({ clientRouteEnforcement: detail.checked })}
      >
        Client Route Enforcement
      </Checkbox>
    </SpaceBetween>
  );
}

interface SettingsSectionsProps extends SectionProps {
  vpcChoice: VpcChoice;
  /** The transport protocol, which only a new endpoint can choose. */
  protocolField?: ReactNode;
}

/** The containers that the standard setup and the Modify page share. */
export function SettingsSections({
  draft,
  errors,
  vpcChoice,
  protocolField,
  onChange,
}: SettingsSectionsProps) {
  const sectionProps = { draft, errors, onChange };
  return (
    <SpaceBetween size="l">
      <ConnectionLogContainer {...sectionProps} />
      <ConnectHandlerContainer {...sectionProps} />
      <Container header={<Header variant="h2">Other parameters</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={<OptionalLabel text="DNS server 1 IP address" />}
            description="Clients use the DNS server of their device when you enter none."
            errorText={errors.firstDnsServer}
          >
            <Input
              value={draft.firstDnsServer}
              placeholder="10.0.0.2"
              onChange={({ detail }) => onChange({ firstDnsServer: detail.value })}
            />
          </FormField>
          <FormField
            label={<OptionalLabel text="DNS server 2 IP address" />}
            errorText={errors.secondDnsServer}
          >
            <Input
              value={draft.secondDnsServer}
              onChange={({ detail }) => onChange({ secondDnsServer: detail.value })}
            />
          </FormField>
          {protocolField}
          <Checkbox
            checked={draft.splitTunnel}
            description="Only traffic to the routes of the endpoint goes through the VPN."
            onChange={({ detail }) => onChange({ splitTunnel: detail.checked })}
          >
            Enable split-tunnel
          </Checkbox>
          <VpcFields {...sectionProps} vpcChoice={vpcChoice} />
          <FormField label="VPN port">
            <RadioGroup
              value={String(draft.vpnPort)}
              items={VPN_PORTS.map((port) => ({ value: String(port), label: String(port) }))}
              onChange={({ detail }) => onChange({ vpnPort: Number(detail.value) })}
            />
          </FormField>
          <SessionFields {...sectionProps} />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
