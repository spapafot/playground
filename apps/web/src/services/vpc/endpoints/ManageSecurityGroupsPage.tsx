import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { toListEditInput } from '../components/list-edit';
import { MANAGE_SECURITY_GROUPS } from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { ManageEndpointForm, ManageEndpointPage } from './ManageEndpointPage';

const CONTROL_ID = 'endpoint-security-groups';

function SecurityGroupsForm({ endpoint }: { endpoint: EndpointSummary }) {
  const [previousIds] = useState(endpoint.securityGroupIds);
  const [groupIds, setGroupIds] = useState(previousIds);
  const [showErrors, setShowErrors] = useState(false);
  const error = groupIds.length === 0 ? 'Choose at least one security group.' : undefined;
  const shownError = showErrors ? error : undefined;
  return (
    <ManageEndpointForm
      endpointId={endpoint.endpointId}
      page={MANAGE_SECURITY_GROUPS}
      settingLabel="security groups"
      toInput={() => {
        setShowErrors(true);
        if (error) return null;
        return toListEditInput(previousIds, groupIds, (edit) => ({ securityGroupIds: edit }));
      }}
    >
      <Container header={<Header variant="h2">Security groups</Header>}>
        <FormField
          label="Security groups"
          description="The groups that control the traffic to the endpoint's network interfaces."
          controlId={CONTROL_ID}
          errorText={shownError}
        >
          <SecurityGroupMultiselect
            controlId={CONTROL_ID}
            vpcId={endpoint.vpcId ?? undefined}
            selectedGroupIds={groupIds}
            invalid={shownError !== undefined}
            onChange={setGroupIds}
          />
        </FormField>
      </Container>
    </ManageEndpointForm>
  );
}

export function ManageSecurityGroupsPage() {
  return (
    <ManageEndpointPage page={MANAGE_SECURITY_GROUPS}>
      {(endpoint) => <SecurityGroupsForm endpoint={endpoint} />}
    </ManageEndpointPage>
  );
}
