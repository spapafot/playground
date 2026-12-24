import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { OptionalLabel } from '../components/OptionalLabel';
import { CreateResourceForm } from '../components/CreateResourceForm';
import { isGone } from '../components/gone-resource';
import { LookupSelect } from '../components/LookupSelect';
import { CustomerGatewayFields } from '../customer-gateways/CustomerGatewayFields';
import { useCustomerGateways } from '../customer-gateways/customer-gateways-queries';
import { TransitGatewayField } from '../transit-gateways/TransitGatewayField';
import { useVirtualPrivateGateways } from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatIdWithName } from '../vpc-format';
import { vpnConnectionPaths } from '../vpc-paths';
import { NetworkCidrFields } from './NetworkCidrFields';
import { StaticPrefixesEditor } from './StaticPrefixesEditor';
import {
  hasTunnelErrors,
  type TunnelDraft,
  type TunnelErrors,
  insideCidrInUseErrors,
  validateTunnels,
} from './tunnel-form';
import { TunnelBandwidthField } from './TunnelBandwidthField';
import { TunnelFields } from './TunnelFields';
import {
  EMPTY_VPN_CONNECTION,
  hasStaticPrefixes,
  insideIpVersionOf,
  type TargetGatewayType,
  toVpnConnectionSettings,
  type VpnConnectionDraft,
} from './vpn-connection-form';
import { formatOutsideIpAddressType } from './vpn-connection-format';
import type { InsideIpVersion, OutsideIpAddressType } from './vpn-connections-api';
import { useCreateVpnConnection } from './vpn-connections-queries';

const TARGET_CONTROL_ID = 'vpn-virtual-private-gateway';
const TRANSIT_GATEWAY_CONTROL_ID = 'vpn-transit-gateway';
const TARGET_DESCRIPTION = 'The gateway on the AWS side of the connection.';
const CUSTOMER_CONTROL_ID = 'vpn-customer-gateway';

interface SectionProps {
  draft: VpnConnectionDraft;
  showErrors: boolean;
  onChange: (changes: Partial<VpnConnectionDraft>) => void;
}

function VirtualPrivateGatewayField({ draft, showErrors, onChange }: SectionProps) {
  const gateways = useVirtualPrivateGateways();
  return (
    <FormField
      label="Virtual private gateway"
      description={TARGET_DESCRIPTION}
      controlId={TARGET_CONTROL_ID}
      errorText={
        showErrors && !draft.virtualPrivateGatewayId
          ? 'Select a virtual private gateway.'
          : undefined
      }
    >
      <LookupSelect
        controlId={TARGET_CONTROL_ID}
        lookup={gateways}
        options={(gateways.data ?? [])
          .filter((gateway) => !isGone(gateway))
          .map(({ virtualPrivateGatewayId: id, name }) => ({
            value: id,
            label: formatIdWithName(id, name),
          }))}
        selectedValue={draft.virtualPrivateGatewayId}
        onChange={(virtualPrivateGatewayId) => onChange({ virtualPrivateGatewayId })}
        resourceLabel="virtual private gateways"
        placeholder="Select a virtual private gateway"
      />
    </FormField>
  );
}

function TargetGatewayField(props: SectionProps) {
  const { draft, showErrors, onChange } = props;
  if (draft.targetType === 'virtual-private-gateway') {
    return <VirtualPrivateGatewayField {...props} />;
  }
  return (
    <TransitGatewayField
      label="Transit gateway"
      description={TARGET_DESCRIPTION}
      controlId={TRANSIT_GATEWAY_CONTROL_ID}
      transitGatewayId={draft.transitGatewayId}
      showErrors={showErrors}
      onChange={(transitGatewayId) => onChange({ transitGatewayId })}
    />
  );
}

/** What only a connection to a transit gateway can have. */
function TransitGatewayOptions({ draft, onChange }: Omit<SectionProps, 'showErrors'>) {
  return (
    <SpaceBetween size="l">
      <FormField label="Tunnel inside IP version">
        <RadioGroup
          value={draft.insideIpVersion}
          items={[
            { value: 'ipv4', label: 'IPv4' },
            { value: 'ipv6', label: 'IPv6' },
          ]}
          onChange={({ detail }) => onChange({ insideIpVersion: detail.value as InsideIpVersion })}
        />
      </FormField>
      <FormField label="Outside IP address type">
        <RadioGroup
          value={draft.outsideIpAddressType}
          items={[
            { value: 'PublicIpv4', label: formatOutsideIpAddressType('PublicIpv4') },
            {
              value: 'Ipv6',
              label: formatOutsideIpAddressType('Ipv6'),
              description: 'Needs a customer gateway with an IPv6 address.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ outsideIpAddressType: detail.value as OutsideIpAddressType })
          }
        />
      </FormField>
      <TunnelBandwidthField
        value={draft.tunnelBandwidth}
        onChange={(tunnelBandwidth) => onChange({ tunnelBandwidth })}
      />
      <Checkbox
        checked={draft.enableAcceleration}
        description="Send the traffic over the AWS network from the edge location that is nearest to your device."
        onChange={({ detail }) => onChange({ enableAcceleration: detail.checked })}
      >
        Enable acceleration
      </Checkbox>
    </SpaceBetween>
  );
}

function ExistingCustomerGatewayField({ draft, showErrors, onChange }: SectionProps) {
  const gateways = useCustomerGateways();
  return (
    <FormField
      label="Customer gateway ID"
      controlId={CUSTOMER_CONTROL_ID}
      errorText={showErrors && !draft.customerGatewayId ? 'Select a customer gateway.' : undefined}
    >
      <LookupSelect
        controlId={CUSTOMER_CONTROL_ID}
        lookup={gateways}
        options={(gateways.data ?? [])
          .filter((gateway) => !isGone(gateway))
          .map(({ customerGatewayId: id, name, ipAddress }) => ({
            value: id,
            label: formatIdWithName(id, name),
            description: ipAddress ?? undefined,
          }))}
        selectedValue={draft.customerGatewayId}
        onChange={(customerGatewayId) => onChange({ customerGatewayId })}
        resourceLabel="customer gateways"
        placeholder="Select a customer gateway"
      />
    </FormField>
  );
}

function CustomerGatewaySection(props: SectionProps) {
  const { draft, showErrors, onChange } = props;
  return draft.isNewCustomerGateway ? (
    <CustomerGatewayFields
      draft={draft.newCustomerGateway}
      showErrors={showErrors}
      onChange={(newCustomerGateway) => onChange({ newCustomerGateway })}
    />
  ) : (
    <ExistingCustomerGatewayField {...props} />
  );
}

interface TunnelSectionProps {
  tunnelNumber: number;
  draft: TunnelDraft;
  insideIpVersion: InsideIpVersion;
  errors: TunnelErrors;
  onChange: (draft: TunnelDraft) => void;
}

/** Closed at first. It opens for an error, which would stay unseen in a closed section. */
function TunnelSection({
  tunnelNumber,
  draft,
  insideIpVersion,
  errors,
  onChange,
}: TunnelSectionProps) {
  const [isOpened, setOpened] = useState(false);
  const isExpanded = isOpened || hasTunnelErrors(errors);
  return (
    <ExpandableSection
      variant="container"
      headerText={<OptionalLabel text={`Tunnel ${tunnelNumber} options`} />}
      expanded={isExpanded}
      onChange={({ detail }) => setOpened(detail.expanded)}
    >
      {isExpanded && (
        <TunnelFields
          tunnelNumber={tunnelNumber}
          draft={draft}
          insideIpVersion={insideIpVersion}
          errors={errors}
          onChange={onChange}
        />
      )}
    </ExpandableSection>
  );
}

export function CreateVpnConnectionPage() {
  const [draft, setDraft] = useState(EMPTY_VPN_CONNECTION);
  const update = (changes: Partial<VpnConnectionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  const creation = useCreateVpnConnection();
  const insideIpVersion = insideIpVersionOf(draft);
  const tunnelErrors = validateTunnels(draft.tunnels, insideIpVersion);
  return (
    <CreateResourceForm
      resourceType="VPN connection"
      description="A Site-to-Site VPN connection joins your network to AWS over two encrypted tunnels."
      paths={vpnConnectionPaths}
      emulatorLimit="vpn-connections"
      namePlaceholder="my-vpn-connection-01"
      creation={creation}
      toSettings={() => toVpnConnectionSettings(draft)}
      getId={(connection) => connection.vpnConnectionId}
      renderSections={(showErrors) =>
        draft.tunnels.map((tunnel, index) => (
          <TunnelSection
            key={index}
            tunnelNumber={index + 1}
            draft={tunnel}
            insideIpVersion={insideIpVersion}
            errors={
              showErrors
                ? { ...insideCidrInUseErrors(tunnel, creation.error), ...tunnelErrors[index] }
                : {}
            }
            onChange={(changed) =>
              update({
                tunnels: draft.tunnels.map((current, item) => (item === index ? changed : current)),
              })
            }
          />
        ))
      }
    >
      {(showErrors) => [
        <FormField key="target-type" label="Target gateway type">
          <RadioGroup
            value={draft.targetType}
            items={[
              { value: 'virtual-private-gateway', label: 'Virtual private gateway' },
              { value: 'transit-gateway', label: 'Transit gateway' },
            ]}
            onChange={({ detail }) => update({ targetType: detail.value as TargetGatewayType })}
          />
        </FormField>,
        <TargetGatewayField key="target" draft={draft} showErrors={showErrors} onChange={update} />,
        <FormField key="customer-gateway" label="Customer gateway">
          <RadioGroup
            value={draft.isNewCustomerGateway ? 'new' : 'existing'}
            items={[
              { value: 'existing', label: 'Existing' },
              { value: 'new', label: 'New' },
            ]}
            onChange={({ detail }) => update({ isNewCustomerGateway: detail.value === 'new' })}
          />
        </FormField>,
        <CustomerGatewaySection
          key="customer-gateway-settings"
          draft={draft}
          showErrors={showErrors}
          onChange={update}
        />,
        <FormField key="routing" label="Routing options">
          <RadioGroup
            value={draft.staticRoutesOnly ? 'static' : 'dynamic'}
            items={[
              { value: 'dynamic', label: 'Dynamic (requires BGP)' },
              { value: 'static', label: 'Static' },
            ]}
            onChange={({ detail }) => update({ staticRoutesOnly: detail.value === 'static' })}
          />
        </FormField>,
        hasStaticPrefixes(draft) && (
          <StaticPrefixesEditor
            key="static-prefixes"
            prefixes={draft.staticPrefixes}
            showErrors={showErrors}
            onChange={(staticPrefixes) => update({ staticPrefixes })}
          />
        ),
        draft.targetType === 'transit-gateway' && (
          <TransitGatewayOptions key="transit-gateway" draft={draft} onChange={update} />
        ),
        <NetworkCidrFields
          key="network-cidrs"
          draft={draft.networkCidrs}
          insideIpVersion={insideIpVersion}
          showErrors={showErrors}
          onChange={(networkCidrs) => update({ networkCidrs })}
        />,
      ]}
    </CreateResourceForm>
  );
}
