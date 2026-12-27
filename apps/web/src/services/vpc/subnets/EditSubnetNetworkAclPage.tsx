import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LookupSelect } from '../components/LookupSelect';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { NetworkAclRulesTable } from '../network-acls/NetworkAclRulesTable';
import { useNetworkAcls, useSetSubnetNetworkAcl } from '../network-acls/network-acls-queries';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { useVpcSubnet } from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

const SELECT_ID = 'subnet-network-acl';

function NetworkAclForm({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const flash = useFormFlash('vpc-edit-subnet-network-acl');
  const networkAcls = useNetworkAcls(subnet.vpcId ?? undefined);
  const save = useSetSubnetNetworkAcl(subnet.subnetId);
  const [openedId] = useState(subnet.networkAclId);
  const [networkAclId, setNetworkAclId] = useState(openedId);
  const detailsPath = vpcPaths.subnet(subnet.subnetId, 'network-acl');
  const chosen = networkAcls.data?.find((acl) => acl.networkAclId === networkAclId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!networkAclId) return;
    if (networkAclId === openedId) {
      navigate(detailsPath);
      return;
    }
    save.mutate(networkAclId, {
      onSuccess: () => {
        flash.reportSuccess(
          `You have successfully changed the network ACL association of ${subnet.subnetId} to ${networkAclId}.`,
        );
        navigate(detailsPath);
      },
      onError: (error) =>
        flash.reportFailure(error, 'Failed to change the network ACL association'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!networkAclId}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Subnet network ACL settings</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs items={[{ label: 'Subnet ID', value: subnet.subnetId }]} />
              <FormField label="Network ACL ID" controlId={SELECT_ID}>
                <LookupSelect
                  controlId={SELECT_ID}
                  lookup={networkAcls}
                  options={(networkAcls.data ?? []).map((acl) => ({
                    value: acl.networkAclId,
                    label: formatIdWithName(acl.networkAclId, acl.name),
                    description: acl.isDefault ? 'Default network ACL' : undefined,
                  }))}
                  selectedValue={networkAclId}
                  onChange={setNetworkAclId}
                  resourceLabel="network ACLs"
                  placeholder="Select a network ACL"
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {chosen && <NetworkAclRulesTable direction="inbound" rules={chosen.inboundRules} />}
          {chosen && <NetworkAclRulesTable direction="outbound" rules={chosen.outboundRules} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditSubnetNetworkAclPage() {
  const { subnetId = '' } = useParams();
  const subnet = useVpcSubnet(subnetId);
  return (
    <ResourceDetailLayout
      id={subnetId}
      heading="Edit network ACL association"
      resourceType="subnet"
      query={subnet}
      listHref={vpcPaths.subnets}
      listTitle="Subnets"
    >
      {(loaded) => <NetworkAclForm subnet={loaded} />}
    </ResourceDetailLayout>
  );
}
