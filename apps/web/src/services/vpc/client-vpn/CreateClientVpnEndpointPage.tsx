import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { DescriptionField } from '../components/DescriptionField';
import { VpcField } from '../components/VpcField';
import { ZoneSubnetsTable } from '../endpoints/ZoneSubnetsTable';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { CertificateField, SamlProviderField } from './ArnFields';
import type {
  ClientVpnIpAddressType,
  ClientVpnSetup,
  ClientVpnTransportProtocol,
} from './client-vpn-api';
import {
  CLIENT_CIDR_EXAMPLE,
  type CreateDraft,
  DEFAULT_CREATE_DRAFT,
  type DraftErrors,
  isValid,
  toQuickstartSetup,
  toStandardSetup,
  validateQuickstart,
  validateStandard,
} from './client-vpn-form';
import { useCreateClientVpnEndpoint } from './client-vpn-queries';
import { SettingsSections } from './SettingsSections';

type SetupMethod = ClientVpnSetup['setup'];

const SETUP_METHODS: Array<{ value: SetupMethod; label: string; description: string }> = [
  {
    value: 'quickstart',
    label: 'Quickstart',
    description: 'Create an endpoint with recommended defaults.',
  },
  {
    value: 'standard',
    label: 'Standard',
    description: 'Configure all settings of the endpoint.',
  },
];
const IP_ADDRESS_TYPES: Array<{ value: ClientVpnIpAddressType; label: string }> = [
  { value: 'ipv4', label: 'IPv4' },
  { value: 'dual-stack', label: 'Dual-stack' },
];
const TRANSPORT_PROTOCOLS: Array<{ value: ClientVpnTransportProtocol; label: string }> = [
  { value: 'udp', label: 'UDP' },
  { value: 'tcp', label: 'TCP' },
];

interface FieldsProps {
  draft: CreateDraft;
  errors: DraftErrors<CreateDraft>;
  onChange: (changes: Partial<CreateDraft>) => void;
}

function ClientCidrField({ draft, errors, onChange }: FieldsProps) {
  return (
    <FormField
      label="Client IPv4 CIDR"
      description="The clients get their addresses from this block, which must not overlap with the VPC. You can't change it later."
      constraintText="The size must be from /22 to /12."
      errorText={errors.clientCidrBlock}
    >
      <Input
        value={draft.clientCidrBlock}
        placeholder={CLIENT_CIDR_EXAMPLE}
        onChange={({ detail }) => onChange({ clientCidrBlock: detail.value })}
      />
    </FormField>
  );
}

function ServerCertificateField({
  draft,
  errors,
  description,
  onChange,
}: FieldsProps & { description: string }) {
  return (
    <CertificateField
      label="Server certificate ARN"
      description={description}
      controlId="client-vpn-server-certificate"
      value={draft.serverCertificateArn}
      errorText={errors.serverCertificateArn}
      onChange={(serverCertificateArn) => onChange({ serverCertificateArn })}
      showsActions
    />
  );
}

function QuickstartFields(props: FieldsProps) {
  const { draft, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <ClientCidrField {...props} />
      <VpcField
        description="All users of the endpoint can reach the IPv4 addresses of this VPC."
        controlId="client-vpn-quickstart-vpc"
        vpcId={draft.vpcId}
        errorText={errors.vpcId}
        onChange={(vpcId) => onChange({ vpcId, subnets: [], securityGroupIds: [] })}
      />
      <ServerCertificateField
        {...props}
        description="The certificate of the endpoint. Clients sign in with a certificate of the same authority."
      />
    </SpaceBetween>
  );
}

function StandardFields(props: FieldsProps & { showErrors: boolean }) {
  const { draft, showErrors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <DescriptionField
        value={draft.description}
        showErrors={showErrors}
        onChange={(description) => onChange({ description })}
      />
      <FormField
        label="Endpoint IP address type"
        description="The addresses that clients use to connect to the endpoint."
      >
        <RadioGroup
          value={draft.endpointIpAddressType}
          items={IP_ADDRESS_TYPES}
          onChange={({ detail }) =>
            onChange({ endpointIpAddressType: detail.value as ClientVpnIpAddressType })
          }
        />
      </FormField>
      <FormField
        label="Traffic IP address type"
        description="The addresses of the traffic inside the VPN."
      >
        <RadioGroup
          value={draft.trafficIpAddressType}
          items={IP_ADDRESS_TYPES}
          onChange={({ detail }) =>
            onChange({ trafficIpAddressType: detail.value as ClientVpnIpAddressType })
          }
        />
      </FormField>
      <ClientCidrField {...props} />
    </SpaceBetween>
  );
}

function AuthenticationContainer(props: FieldsProps) {
  const { draft, errors, onChange } = props;
  return (
    <Container
      header={
        <Header variant="h2" description="You can't change the authentication methods later.">
          Authentication
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ServerCertificateField {...props} description="The certificate of the endpoint." />
        <FormField label="Authentication methods" errorText={errors.usesMutualAuthentication}>
          <SpaceBetween size="s">
            <Checkbox
              checked={draft.usesMutualAuthentication}
              description="Clients sign in with a certificate."
              onChange={({ detail }) => onChange({ usesMutualAuthentication: detail.checked })}
            >
              Use mutual authentication
            </Checkbox>
            <Checkbox
              checked={draft.usesFederatedAuthentication}
              description="Users sign in with a SAML 2.0 identity provider."
              onChange={({ detail }) => onChange({ usesFederatedAuthentication: detail.checked })}
            >
              Use user-based authentication
            </Checkbox>
          </SpaceBetween>
        </FormField>
        {draft.usesMutualAuthentication && (
          <CertificateField
            label="Client certificate ARN"
            description="The server certificate works here too when the same authority signed the client certificates."
            controlId="client-vpn-client-certificate"
            value={draft.clientCertificateArn}
            errorText={errors.clientCertificateArn}
            onChange={(clientCertificateArn) => onChange({ clientCertificateArn })}
          />
        )}
        {draft.usesFederatedAuthentication && (
          <SamlProviderField
            controlId="client-vpn-saml-provider"
            value={draft.samlProviderArn}
            errorText={errors.samlProviderArn}
            onChange={(samlProviderArn) => onChange({ samlProviderArn })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function TransportProtocolField({ draft, onChange }: Omit<FieldsProps, 'errors'>) {
  return (
    <FormField label="Transport protocol" description="You can't change it later.">
      <RadioGroup
        value={draft.transportProtocol}
        items={TRANSPORT_PROTOCOLS}
        onChange={({ detail }) =>
          onChange({ transportProtocol: detail.value as ClientVpnTransportProtocol })
        }
      />
    </FormField>
  );
}

export function CreateClientVpnEndpointPage() {
  const [method, setMethod] = useState<SetupMethod>('standard');
  const [draft, setDraft] = useState(DEFAULT_CREATE_DRAFT);
  const isQuickstart = method === 'quickstart';
  const errors = isQuickstart ? validateQuickstart(draft) : validateStandard(draft);
  const onChange = (changes: Partial<CreateDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function toSetup(): ClientVpnSetup | null {
    if (!isValid(errors)) return null;
    return isQuickstart ? toQuickstartSetup(draft) : toStandardSetup(draft);
  }

  return (
    <CreateResourceForm
      resourceType="Client VPN endpoint"
      description="A Client VPN endpoint lets single computers connect to a VPC with an OpenVPN client."
      paths={clientVpnEndpointPaths}
      emulatorLimit="client-vpn"
      namePlaceholder="my-client-vpn-endpoint"
      creation={useCreateClientVpnEndpoint()}
      toSettings={toSetup}
      getId={(endpoint) => endpoint.clientVpnEndpointId}
      leadingSection={
        <Container header={<Header variant="h2">Choose setup method</Header>}>
          <Tiles
            ariaLabel="Choose setup method"
            value={method}
            items={SETUP_METHODS}
            onChange={({ detail }) => setMethod(detail.value as SetupMethod)}
          />
        </Container>
      }
      renderSections={(showErrors) => {
        const shownErrors = showErrors ? errors : {};
        if (isQuickstart) {
          return (
            <ZoneSubnetsTable
              vpcId={draft.vpcId}
              choices={draft.subnets}
              description="The endpoint is associated with these subnets, one per Availability Zone."
              errorText={shownErrors.subnets}
              onChange={(subnets) => onChange({ subnets })}
            />
          );
        }
        return (
          <SpaceBetween size="l">
            <AuthenticationContainer draft={draft} errors={shownErrors} onChange={onChange} />
            <SettingsSections
              draft={draft}
              errors={shownErrors}
              vpcChoice="optional"
              protocolField={<TransportProtocolField draft={draft} onChange={onChange} />}
              onChange={onChange}
            />
          </SpaceBetween>
        );
      }}
    >
      {(showErrors) => {
        const fieldsProps = { draft, errors: showErrors ? errors : {}, onChange };
        return isQuickstart ? (
          <QuickstartFields {...fieldsProps} />
        ) : (
          <StandardFields {...fieldsProps} showErrors={showErrors} />
        );
      }}
    </CreateResourceForm>
  );
}
