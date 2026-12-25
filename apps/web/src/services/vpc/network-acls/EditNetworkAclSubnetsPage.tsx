import { useNavigate, useParams } from 'react-router-dom';

import { formatValue } from '../../ec2/ec2-format';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { SubnetAssociationsForm } from '../components/SubnetAssociationsForm';
import { useFormFlash } from '../../../shell/use-form-flash';
import type { SaveSubnetAssociationsInput } from '../subnets/subnet-types';
import { networkAclPaths } from '../vpc-paths';
import { EDIT_SUBNETS_PAGE } from './network-acl-pages';
import { useNetworkAcl, useSaveNetworkAclSubnets } from './network-acls-queries';

/** Subnets that leave get the VPC's default ACL, so that one cannot let its own subnets go. */
export function EditNetworkAclSubnetsPage() {
  const { networkAclId = '' } = useParams();
  const navigate = useNavigate();
  const flash = useFormFlash('vpc-edit-network-acl-subnets');
  const networkAcl = useNetworkAcl(networkAclId);
  const save = useSaveNetworkAclSubnets(networkAclId);
  const detailsPath = networkAclPaths.details(networkAclId, EDIT_SUBNETS_PAGE.tab);

  function saveSubnets(input: SaveSubnetAssociationsInput): void {
    save.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`The subnets of network ACL ${networkAclId} were updated.`);
        navigate(detailsPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update subnet associations'),
    });
  }

  return (
    <ResourceDetailLayout
      id={networkAclId}
      heading={EDIT_SUBNETS_PAGE.title}
      resourceType="network ACL"
      query={networkAcl}
      listHref={networkAclPaths.list}
      listTitle="Network ACLs"
    >
      {(acl) => (
        <SubnetAssociationsForm
          vpcId={acl.vpcId}
          associatedIds={acl.subnetIds}
          currentColumn={{
            id: 'networkAclId',
            header: 'Network ACL ID',
            cell: (subnet) => formatValue(subnet.networkAclId),
          }}
          lockedIds={acl.isDefault ? acl.subnetIds : []}
          isSaving={save.isPending}
          onSave={saveSubnets}
          onClose={() => navigate(detailsPath)}
        />
      )}
    </ResourceDetailLayout>
  );
}
