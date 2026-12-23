import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { isGone } from '../components/gone-resource';
import { LookupSelect } from '../components/LookupSelect';
import { CustomerGatewayFields } from '../customer-gateways/CustomerGatewayFields';
import { useCustomerGateways } from '../customer-gateways/customer-gateways-queries';
import { useVirtualPrivateGateways } from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatIdWithName } from '../vpc-format';
import { vpnConnectionPaths } from '../vpc-paths';
import { NetworkCidrFields } from './NetworkCidrFields';
import { StaticPrefixesEditor } from './StaticPrefixesEditor';
import {
  hasTunnelErrors,
  type TunnelDraft,
  type TunnelErrors,
  validateTunnels,
} from './tunnel-form';
import { TunnelFields } from './TunnelFields';
import {
  EMPTY_VPN_CONNECTION,
  toVpnConnectionSettings,
  type VpnConnectionDraft,
} from './vpn-connection-form';
import { useCreateVpnConnection } from './vpn-connections-queries';

const TARGET_CONTROL_ID = 'vpn-virtual-private-gateway';
const CUSTOMER_CONTROL_ID = 'vpn-customer-gateway';

interface SectionProps {
  draft: VpnConnectionDraft;
  showErrors: boolean;
  onChange: (changes: Partial<VpnConnectionDraft>) => void;
}

function TargetGatewayField({ draft, showErrors, onChange }: SectionProps) {
  const gateways = useVirtualPrivateGateways();
  return (
    <FormField
      label="Virtual private gateway"
      description="The gateway on the AWS side of the connection."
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
  errors: TunnelErrors;
  onChange: (draft: TunnelDraft) => void;
}

/** Closed at first. It opens for an error, which would stay unseen in a closed section. */
function TunnelSection({ tunnelNumber, draft, errors, onChange }: TunnelSectionProps) {
  const [isOpened, setOpened] = useState(false);
  const isExpanded = isOpened || hasTunnelErrors(errors);
  return (
    <ExpandableSection
      variant="container"
      headerText={`Tunnel ${tunnelNumber} options - optional`}
      expanded={isExpanded}
      onChange={({ detail }) => setOpened(detail.expanded)}
    >
      {isExpanded && (
        <TunnelFields
          tunnelNumber={tunnelNumber}
          draft={draft}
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
  const tunnelErrors = validateTunnels(draft.tunnels);
  return (
    <CreateResourceForm
      resourceType="VPN connection"
      description="A Site-to-Site VPN connection joins your network to a VPC over two encrypted tunnels."
      paths={vpnConnectionPaths}
      namePlaceholder="my-vpn-connection-01"
      creation={useCreateVpnConnection()}
      toSettings={() => toVpnConnectionSettings(draft)}
      getId={(connection) => connection.vpnConnectionId}
      renderSections={(showErrors) =>
        draft.tunnels.map((tunnel, index) => (
          <TunnelSection
            key={index}
            tunnelNumber={index + 1}
            draft={tunnel}
            errors={(showErrors && tunnelErrors[index]) || {}}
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
        draft.staticRoutesOnly && (
          <StaticPrefixesEditor
            key="static-prefixes"
            prefixes={draft.staticPrefixes}
            showErrors={showErrors}
            onChange={(staticPrefixes) => update({ staticPrefixes })}
          />
        ),
        <NetworkCidrFields
          key="network-cidrs"
          draft={draft.networkCidrs}
          insideIpVersion="ipv4"
          showErrors={showErrors}
          onChange={(networkCidrs) => update({ networkCidrs })}
        />,
      ]}
    </CreateResourceForm>
  );
}
