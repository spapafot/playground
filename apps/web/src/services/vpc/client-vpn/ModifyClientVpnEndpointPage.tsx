import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import {
  changedTogether,
  changedValues,
  orUnchanged,
  type Unchanged,
} from '../components/changed-values';
import { DescriptionField } from '../components/DescriptionField';
import { EditResourceForm } from '../components/EditResourceForm';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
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
  const [opened] = useState(endpoint);
  const [draft, setDraft] = useState(() => toSettingsDraft(opened));
  const onChange = (changes: Partial<SettingsDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  // EC2 keeps the groups of the old VPC when a change names none
  const needsSecurityGroup =
    draft.vpcId !== null && (draft.vpcId !== opened.vpcId || opened.securityGroupIds.length > 0);
  const errors = validateSettings(draft, {
    needsSecurityGroup,
    takesIpv6: hasIpv6Traffic(endpoint.trafficIpAddressType),
  });

  function toInput(): ModifyClientVpnInput | Unchanged | null {
    if (!isValid(errors)) return null;
    const saved = toSettings(toSettingsDraft(opened));
    const { securityGroupIds, dnsServers, connectionLog, ...changes } = changedValues(
      saved,
      toSettings(draft),
    );
    return orUnchanged({
      ...changes,
      ...(connectionLog !== undefined && {
        connectionLog: changedTogether(saved.connectionLog, connectionLog),
      }),
      ...(securityGroupIds && {
        securityGroupIds: toListEdit(saved.securityGroupIds, securityGroupIds),
      }),
      ...(dnsServers && { dnsServers: { servers: dnsServers, previous: saved.dnsServers } }),
    });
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
          <EmulatorLimitAlert limit="client-vpn" />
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
                showsActions
              />
            </SpaceBetween>
          </Container>
          <SettingsSections
            draft={draft}
            errors={showErrors ? errors : {}}
            vpcChoice={getVpcChoice(opened)}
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
