import { useNavigate, useParams } from 'react-router-dom';

import { useFormFlash } from '../../../shell/use-form-flash';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { SubnetAssociationsForm } from '../components/SubnetAssociationsForm';
import type { SaveSubnetAssociationsInput } from '../subnets/subnet-types';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { useRouteTable, useSaveSubnetAssociations } from './route-tables-queries';

/**
 * Edit subnet associations: subnets that join get AssociateRouteTable (or a replaced
 * association), subnets that leave fall back to the main route table.
 */
export function EditSubnetAssociationsPage() {
  const { routeTableId = '' } = useParams();
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-edit-subnet-associations-${routeTableId}`);
  const routeTable = useRouteTable(routeTableId);
  const save = useSaveSubnetAssociations(routeTableId);
  const detailsPath = vpcPaths.routeTable(routeTableId, 'subnet-associations');

  function saveSubnets(input: SaveSubnetAssociationsInput): void {
    save.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(
          `You have successfully updated subnet associations for ${routeTableId}.`,
        );
        navigate(detailsPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update subnet associations'),
    });
  }

  return (
    <ResourceDetailLayout
      id={routeTableId}
      heading="Edit subnet associations"
      resourceType="route table"
      query={routeTable}
      listHref={vpcPaths.routeTables}
      listTitle="Route tables"
    >
      {(table) => (
        <SubnetAssociationsForm
          vpcId={table.vpcId}
          associatedIds={table.subnetAssociations.map(({ subnetId }) => subnetId)}
          currentColumn={{
            id: 'routeTableId',
            header: 'Route table ID',
            cell: (subnet) => formatIdWithName(subnet.routeTableId, subnet.routeTableName),
          }}
          isSaving={save.isPending}
          onSave={saveSubnets}
          onClose={() => navigate(detailsPath)}
        />
      )}
    </ResourceDetailLayout>
  );
}
