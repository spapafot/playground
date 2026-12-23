import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DescriptionField } from '../components/DescriptionField';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { CertificateField } from './ArnFields';
import {
  clientVpnApi,
  type ClientVpnEndpointSummary,
  type ClientVpnSettings,
} from './client-vpn-api';
import {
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
  const [draft, setDraft] = useState(() => toSettingsDraft(endpoint));
  const onChange = (changes: Partial<SettingsDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  // EC2 keeps the groups of the old VPC when a change names none
  const needsSecurityGroup =
    draft.vpcId !== null &&
    (draft.vpcId !== endpoint.vpcId || endpoint.securityGroupIds.length > 0);
  const errors = validateSettings(draft, { needsSecurityGroup });
  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useClientVpnChange((settings: ClientVpnSettings) =>
        clientVpnApi.modify(id, settings),
      )}
      toInput={() => (isValid(errors) ? toSettings(draft) : null)}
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
