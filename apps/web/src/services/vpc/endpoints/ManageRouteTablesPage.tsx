import { useState } from 'react';

import { toListEditInput } from '../components/list-edit';
import { MANAGE_ROUTE_TABLES } from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { ManageEndpointForm, ManageEndpointPage } from './ManageEndpointPage';
import { RouteTablesTable } from './RouteTablesTable';

function RouteTablesForm({ endpoint }: { endpoint: EndpointSummary }) {
  const [previousIds] = useState(endpoint.routeTableIds);
  const [routeTableIds, setRouteTableIds] = useState(previousIds);
  return (
    <ManageEndpointForm
      endpointId={endpoint.endpointId}
      page={MANAGE_ROUTE_TABLES}
      settingLabel="route tables"
      toInput={() =>
        toListEditInput(previousIds, routeTableIds, (edit) => ({ routeTableIds: edit }))
      }
    >
      <RouteTablesTable
        vpcId={endpoint.vpcId}
        selectedIds={routeTableIds}
        onChange={setRouteTableIds}
      />
    </ManageEndpointForm>
  );
}

export function ManageRouteTablesPage() {
  return (
    <ManageEndpointPage page={MANAGE_ROUTE_TABLES}>
      {(endpoint) => <RouteTablesForm endpoint={endpoint} />}
    </ManageEndpointPage>
  );
}
