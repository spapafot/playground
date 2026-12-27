import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { useSubnets } from '../../ec2/shared/network-queries';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useNameAndTags } from '../components/use-name-and-tags';
import { natGatewayPaths } from '../vpc-paths';
import { ElasticIpField } from './ElasticIpField';
import {
  EMPTY_NAT_GATEWAY_DRAFT,
  type NatGatewayDraft,
  validateNatGateway,
} from './nat-gateway-form';
import type { CreateNatGatewayInput, NatConnectivityType } from './nat-gateways-api';
import { useCreateNatGateway } from './nat-gateways-queries';

const FLASH_ID = 'vpc-create-nat-gateway';
const SUBNET_CONTROL_ID = 'nat-gateway-subnet';
const CONNECTIVITY_ITEMS: ReadonlyArray<{ value: NatConnectivityType; label: string }> = [
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

function toInput(draft: NatGatewayDraft): Omit<CreateNatGatewayInput, 'name' | 'tags'> {
  const subnetId = draft.subnetId ?? '';
  if (draft.connectivityType === 'private') {
    return {
      subnetId,
      connectivityType: 'private',
      privateIpAddress: draft.privateIpAddress.trim() || undefined,
    };
  }
  return {
    subnetId,
    connectivityType: 'public',
    allocationId: draft.allocationId ?? undefined,
    secondaryAllocationIds: draft.secondaryAllocationId ? [draft.secondaryAllocationId] : undefined,
  };
}

export function CreateNatGatewayPage() {
  const navigate = useNavigate();
  const flash = useFormFlash(FLASH_ID);
  const createNatGateway = useCreateNatGateway();
  const subnets = useSubnets();
  const nameAndTags = useNameAndTags();
  const [draft, setDraft] = useState<NatGatewayDraft>(EMPTY_NAT_GATEWAY_DRAFT);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const subnetCidr =
    subnets.data?.find((subnet) => subnet.subnetId === draft.subnetId)?.cidrBlock ?? null;
  const errors = validateNatGateway(draft, subnetCidr);
  const shownErrors = hasSubmitted ? errors : {};
  const isPublic = draft.connectivityType === 'public';

  const update = (changes: Partial<NatGatewayDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean) || !nameAndTags.isValid) return;
    createNatGateway.mutate(
      { ...toInput(draft), ...nameAndTags.toInput() },
      {
        onSuccess: ({ natGatewayId }) => {
          flash.reportSuccess(`NAT gateway ${natGatewayId} was created.`);
          navigate(natGatewayPaths.details(natGatewayId));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create NAT gateway'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create NAT gateway" />}
            description="A highly available, managed Network Address Translation (NAT) service that instances in private subnets can use to connect to services in other VPCs, on-premises networks, or the internet."
          >
            Create NAT gateway
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create NAT gateway"
            isSubmitting={createNatGateway.isPending}
            onCancel={() => navigate(natGatewayPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">NAT gateway settings</Header>}>
            <SpaceBetween size="l">
              <NameTagField
                form={nameAndTags}
                showErrors={hasSubmitted}
                placeholder="my-nat-gateway-01"
              />
              <FormField
                label="Subnet"
                description="Select a subnet in which to create the NAT gateway."
                controlId={SUBNET_CONTROL_ID}
                errorText={shownErrors.subnetId}
              >
                <SubnetSelect
                  controlId={SUBNET_CONTROL_ID}
                  selectedSubnetId={draft.subnetId}
                  invalid={shownErrors.subnetId !== undefined}
                  onChange={(subnetId) => update({ subnetId })}
                />
              </FormField>
              <FormField
                label="Connectivity type"
                description="Select a connectivity type for the NAT gateway."
              >
                <RadioGroup
                  value={draft.connectivityType}
                  items={[...CONNECTIVITY_ITEMS]}
                  onChange={({ detail }) =>
                    update({ connectivityType: detail.value as NatConnectivityType })
                  }
                />
              </FormField>
              {isPublic && (
                <ElasticIpField
                  controlId="nat-gateway-elastic-ip"
                  label="Elastic IP allocation ID"
                  description="Assign an Elastic IP address to the NAT gateway."
                  selectedAllocationId={draft.allocationId}
                  excludedAllocationIds={[draft.secondaryAllocationId]}
                  errorText={shownErrors.allocationId}
                  onChange={(allocationId) => update({ allocationId })}
                />
              )}
              {isPublic ? (
                <ExpandableSection headerText="Additional settings">
                  <ElasticIpField
                    controlId="nat-gateway-secondary-elastic-ip"
                    label="Secondary Elastic IP allocation ID"
                    description="A public NAT gateway can have two Elastic IP addresses."
                    isOptional
                    selectedAllocationId={draft.secondaryAllocationId}
                    excludedAllocationIds={[draft.allocationId]}
                    onChange={(secondaryAllocationId) => update({ secondaryAllocationId })}
                  />
                </ExpandableSection>
              ) : (
                <FormField
                  label={
                    <>
                      Primary private IPv4 address - <i>optional</i>
                    </>
                  }
                  description="If you leave this empty, an address of the subnet is assigned automatically."
                  errorText={shownErrors.privateIpAddress}
                >
                  <Input
                    value={draft.privateIpAddress}
                    ariaLabel="Primary private IPv4 address"
                    placeholder="10.0.0.10"
                    onChange={({ detail }) => update({ privateIpAddress: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <TagsContainer form={nameAndTags} showErrors={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
