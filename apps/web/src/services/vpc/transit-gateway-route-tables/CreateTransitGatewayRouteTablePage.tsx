import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { TransitGatewayField } from '../transit-gateways/TransitGatewayField';
import { transitGatewayRouteTablePaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useCreateTransitGatewayRouteTable } from './route-tables-queries';

export function CreateTransitGatewayRouteTablePage() {
  const [searchParams] = useSearchParams();
  const [transitGatewayId, setTransitGatewayId] = useState(
    searchParams.get(VPC_SEARCH_PARAMS.transitGatewayId),
  );
  return (
    <CreateResourceForm
      resourceType="transit gateway route table"
      description="A route table decides where a transit gateway sends the traffic of the attachments that are associated with it."
      paths={transitGatewayRouteTablePaths}
      namePlaceholder="my-transit-gateway-route-table-01"
      creation={useCreateTransitGatewayRouteTable()}
      toSettings={() => (transitGatewayId ? { transitGatewayId } : null)}
      getId={(routeTable) => routeTable.routeTableId}
    >
      {(showErrors) => (
        <TransitGatewayField
          description="The route table is for the attachments of this transit gateway."
          controlId="route-table-transit-gateway"
          transitGatewayId={transitGatewayId}
          showErrors={showErrors}
          onChange={setTransitGatewayId}
        />
      )}
    </CreateResourceForm>
  );
}
