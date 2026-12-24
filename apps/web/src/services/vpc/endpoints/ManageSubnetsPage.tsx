import { useState } from 'react';

import { toListEditInput } from '../components/list-edit';
import type { SubnetChoice } from './endpoint-form';
import { MANAGE_SUBNETS } from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { ManageEndpointForm, ManageEndpointPage } from './ManageEndpointPage';
import { ZoneSubnetsTable } from './ZoneSubnetsTable';

function SubnetsForm({ endpoint }: { endpoint: EndpointSummary }) {
  const [previousIds] = useState(endpoint.subnetIds);
  const [choices, setChoices] = useState<SubnetChoice[]>(() =>
    previousIds.map((subnetId) => ({ subnetId, ipv4Address: '' })),
  );
  const [showErrors, setShowErrors] = useState(false);
  const error = choices.length === 0 ? 'Choose at least one subnet.' : undefined;
  return (
    <ManageEndpointForm
      endpointId={endpoint.endpointId}
      page={MANAGE_SUBNETS}
      settingLabel="subnets"
      toInput={() => {
        setShowErrors(true);
        if (error) return null;
        const subnetIds = choices.map((choice) => choice.subnetId);
        return toListEditInput(previousIds, subnetIds, (edit) => ({ subnetIds: edit }));
      }}
    >
      <ZoneSubnetsTable
        vpcId={endpoint.vpcId}
        choices={choices}
        errorText={showErrors ? error : undefined}
        onChange={setChoices}
      />
    </ManageEndpointForm>
  );
}

export function ManageSubnetsPage() {
  return (
    <ManageEndpointPage page={MANAGE_SUBNETS}>
      {(endpoint) => <SubnetsForm endpoint={endpoint} />}
    </ManageEndpointPage>
  );
}
