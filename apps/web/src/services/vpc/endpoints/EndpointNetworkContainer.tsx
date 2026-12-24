import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { useGoneSecurityGroupsWarning } from '../components/gone-security-groups';
import { type EndpointDraft, type EndpointErrors, endpointTypeOf } from './endpoint-form';
import { IP_ADDRESS_TYPE_LABELS } from './endpoint-format';
import type { EndpointIpAddressType } from './endpoints-api';

const VPC_CONTROL_ID = 'endpoint-vpc';
const SUBNET_CONTROL_ID = 'endpoint-subnet';
const SECURITY_GROUPS_CONTROL_ID = 'endpoint-security-groups';

const IP_ADDRESS_TYPES = Object.entries(IP_ADDRESS_TYPE_LABELS).map(([value, label]) => ({
  value: value as EndpointIpAddressType,
  label,
}));

interface EndpointSettingsProps {
  draft: EndpointDraft;
  errors: Partial<EndpointErrors>;
  onChange: (changes: Partial<EndpointDraft>) => void;
}

/** "Network settings": the VPC, and for interface endpoints how its DNS names resolve. */
export function NetworkSettingsContainer({ draft, errors, onChange }: EndpointSettingsProps) {
  const type = endpointTypeOf(draft);
  return (
    <Container
      header={
        <Header variant="h2" description="Select the VPC in which to create the endpoint.">
          Network settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="VPC"
          description="The VPC in which to create your endpoint."
          controlId={VPC_CONTROL_ID}
          errorText={errors.vpcId}
        >
          <VpcSelect
            controlId={VPC_CONTROL_ID}
            selectedVpcId={draft.vpcId}
            invalid={errors.vpcId !== undefined}
            onChange={(vpcId) =>
              // They all belong to the VPC that was chosen before
              onChange({ vpcId, subnets: [], securityGroupIds: [], routeTableIds: [] })
            }
          />
        </FormField>
        {type === 'Interface' && draft.service?.hasPrivateDnsName && (
          <FormField label="DNS name" errorText={errors.privateDns}>
            <Checkbox
              checked={draft.privateDnsEnabled}
              description="Requests from the VPC to the service's own DNS name then go through the endpoint."
              onChange={({ detail }) => onChange({ privateDnsEnabled: detail.checked })}
            >
              Enable DNS name
            </Checkbox>
          </FormField>
        )}
        {type === 'InstanceConnect' && (
          <FormField label="Client IP preservation">
            <Checkbox
              checked={draft.preserveClientIp}
              description="The instance sees the client's address as the source of a connection. Otherwise it sees the address of the endpoint."
              onChange={({ detail }) => onChange({ preserveClientIp: detail.checked })}
            >
              Preserve Client IP
            </Checkbox>
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** "Subnet" of the endpoint types that have a single one. */
export function SingleSubnetContainer({ draft, errors, onChange }: EndpointSettingsProps) {
  return (
    <Container header={<Header variant="h2">Subnet</Header>}>
      <FormField
        label="Subnet"
        description="The subnet in which to create the endpoint."
        controlId={SUBNET_CONTROL_ID}
        errorText={errors.subnets}
      >
        <SubnetSelect
          controlId={SUBNET_CONTROL_ID}
          vpcId={draft.vpcId ?? undefined}
          selectedSubnetId={draft.subnets[0]?.subnetId ?? null}
          disabled={draft.vpcId === null}
          invalid={errors.subnets !== undefined}
          onChange={(subnetId) =>
            onChange({ subnets: subnetId ? [{ subnetId, ipv4Address: '' }] : [] })
          }
        />
      </FormField>
    </Container>
  );
}

export function IpAddressTypeContainer({ draft, errors, onChange }: EndpointSettingsProps) {
  const supportsIpv6 = draft.category === 'instance-connect' || draft.service?.supportsIpv6;
  return (
    <Container header={<Header variant="h2">IP address type</Header>}>
      <FormField
        label="IP address type"
        description="The addresses of the endpoint's network interfaces. You can't change them later."
        errorText={errors.ipAddressType}
      >
        <RadioGroup
          value={draft.ipAddressType}
          items={IP_ADDRESS_TYPES.map((item) => ({
            ...item,
            disabled: item.value !== 'ipv4' && !supportsIpv6,
          }))}
          onChange={({ detail }) =>
            onChange({ ipAddressType: detail.value as EndpointIpAddressType })
          }
        />
      </FormField>
    </Container>
  );
}

export function SecurityGroupsContainer({ draft, onChange }: EndpointSettingsProps) {
  const { vpcId, securityGroupIds } = draft;
  const goneWarning = useGoneSecurityGroupsWarning(vpcId ?? undefined, securityGroupIds);
  return (
    <Container header={<Header variant="h2">Security groups</Header>}>
      <FormField
        label={
          <>
            Security groups - <i>optional</i>
          </>
        }
        description="The groups that control the traffic to the endpoint. The VPC's default group is used when you choose none."
        controlId={SECURITY_GROUPS_CONTROL_ID}
        warningText={goneWarning}
      >
        <SecurityGroupMultiselect
          controlId={SECURITY_GROUPS_CONTROL_ID}
          vpcId={vpcId ?? undefined}
          selectedGroupIds={securityGroupIds}
          disabled={vpcId === null}
          onChange={(groupIds) => onChange({ securityGroupIds: groupIds })}
        />
      </FormField>
    </Container>
  );
}
