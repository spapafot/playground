import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DescriptionField } from '../components/DescriptionField';
import { EditResourceForm } from '../components/EditResourceForm';
import { toListEdit } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { CertificateField } from './ArnFields';
import {
  clientVpnApi,
  type ClientVpnEndpointSummary,
  type ModifyClientVpnInput,
} from './client-vpn-api';
import {
  hasIpv6Traffic,
  isValid,
  type SettingsDraft,
  toSettings,
  toSettingsDraft,
  validateSettings,
} from './client-vpn-form';
import { AVAILABLE, MODIFY_TITLE } from './client-vpn-pages';
import { useClientVpnChange, useClientVpnEndpoint } from './client-vpn-queries';
import { SettingsSections, type VpcChoice } from './SettingsSections';

function getVpcChoice({ state, vpcId }: ClientVpnEndpointSummary): VpcChoice {
  if (vpcId === null) return 'optional';
  return state === AVAILABLE ? 'fixed' : 'required';
}

function ModifyForm({ endpoint }: { endpoint: ClientVpnEndpointSummary }) {
  const { clientVpnEndpointId: id } = endpoint;
  const [saved] = useState(endpoint);
  const [draft, setDraft] = useState(() => toSettingsDraft(saved));
  const onChange = (changes: Partial<SettingsDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  // EC2 keeps the groups of the old VPC when a change names none
  const needsSecurityGroup =
    draft.vpcId !== null &&
    (draft.vpcId !== endpoint.vpcId || endpoint.securityGroupIds.length > 0);
  const errors = validateSettings(draft, {
    needsSecurityGroup,
    takesIpv6: hasIpv6Traffic(saved.trafficIpAddressType),
  });

  function toInput(): ModifyClientVpnInput | null {
    if (!isValid(errors)) return null;
    const settings = toSettings(draft);
    return {
      ...settings,
      securityGroupIds: toListEdit(saved.securityGroupIds, settings.securityGroupIds),
      previousDnsServers: saved.dnsServers,
    };
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useClientVpnChange((input: ModifyClientVpnInput) => clientVpnApi.modify(id, input))}
      toInput={toInput}
      successText={`Client VPN endpoint ${id} was modified.`}
      failureHeader={`Failed to modify ${id}`}
      returnPath={clientVpnEndpointPaths.details(id)}
      submitLabel={MODIFY_TITLE}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Client VPN endpoint settings</Header>}>
            <SpaceBetween size="l">
              <DescriptionField
                value={draft.description}
                showErrors={showErrors}
                onChange={(description) => onChange({ description })}
              />
              <CertificateField
                label="Server certificate ARN"
                description="The certificate of the endpoint."
                controlId="client-vpn-server-certificate"
                value={draft.serverCertificateArn}
                errorText={showErrors ? errors.serverCertificateArn : undefined}
                onChange={(serverCertificateArn) => onChange({ serverCertificateArn })}
              />
            </SpaceBetween>
          </Container>
          <SettingsSections
            draft={draft}
            errors={showErrors ? errors : {}}
            vpcChoice={getVpcChoice(endpoint)}
            onChange={onChange}
          />
        </SpaceBetween>
      )}
    </EditResourceForm>
  );
}

export function ModifyClientVpnEndpointPage() {
  const { clientVpnEndpointId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={clientVpnEndpointId}
      heading={MODIFY_TITLE}
      resourceType="Client VPN endpoint"
      query={useClientVpnEndpoint(clientVpnEndpointId)}
      listHref={clientVpnEndpointPaths.list}
      listTitle="Client VPN endpoints"
    >
      {(endpoint) => <ModifyForm endpoint={endpoint} />}
    </ResourceDetailLayout>
  );
}
