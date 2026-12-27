import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useNameAndTags } from '../components/use-name-and-tags';
import { networkAclPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useCreateNetworkAcl } from './network-acls-queries';

const FLASH_ID = 'vpc-create-network-acl';
const VPC_CONTROL_ID = 'network-acl-vpc';

export function CreateNetworkAclPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const flash = useFormFlash(FLASH_ID);
  const createNetworkAcl = useCreateNetworkAcl();
  const nameAndTags = useNameAndTags();
  const [vpcId, setVpcId] = useState(searchParams.get(VPC_SEARCH_PARAMS.vpcId));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const vpcError = hasSubmitted && !vpcId ? 'Select a VPC.' : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!vpcId || !nameAndTags.isValid) return;
    createNetworkAcl.mutate(
      { vpcId, ...nameAndTags.toInput() },
      {
        onSuccess: ({ networkAclId }) => {
          flash.reportSuccess(`Network ACL ${networkAclId} was created.`);
          navigate(networkAclPaths.details(networkAclId));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create network ACL'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create network ACL" />}
            description="A network ACL is an optional layer of security that acts as a firewall for controlling traffic in and out of a subnet."
          >
            Create network ACL
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create network ACL"
            isSubmitting={createNetworkAcl.isPending}
            onCancel={() => navigate(networkAclPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Network ACL settings</Header>}>
            <SpaceBetween size="l">
              <NameTagField
                form={nameAndTags}
                showErrors={hasSubmitted}
                placeholder="my-network-acl-01"
              />
              <FormField
                label="VPC"
                description="VPC to use for this network ACL."
                controlId={VPC_CONTROL_ID}
                errorText={vpcError}
              >
                <VpcSelect
                  controlId={VPC_CONTROL_ID}
                  selectedVpcId={vpcId}
                  invalid={vpcError !== undefined}
                  onChange={setVpcId}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <TagsContainer form={nameAndTags} showErrors={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
