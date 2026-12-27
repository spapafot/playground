import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  buildHttpVpcLinkInput,
  buildRestVpcLinkInput,
  createDefaultVpcLinkValues,
  hasVpcLinkErrors,
  type VpcLinkFormErrors,
  type VpcLinkFormValues,
  validateVpcLink,
} from './vpc-link-form-model';
import {
  useCreateHttpVpcLink,
  useCreateRestVpcLink,
  useHttpVpcLinks,
  useRestVpcLinks,
  useVpcLinkNetwork,
} from './vpc-links-queries';
import type { VpcLinkKind, VpcLinkNetwork } from './vpc-links-types';

const KIND_TILES = [
  {
    value: 'rest',
    label: 'VPC link for REST APIs',
    description: 'Reaches a network load balancer in your VPC.',
  },
  {
    value: 'http',
    label: 'VPC link for HTTP APIs',
    description: 'Reaches load balancers and Cloud Map services through subnets in your VPC.',
  },
];
const NETWORK_LOAD_BALANCER = 'network';

interface FieldsProps {
  values: VpcLinkFormValues;
  errors: VpcLinkFormErrors;
  network: { data: VpcLinkNetwork | undefined; isPending: boolean; isError: boolean };
  onChange: (changes: Partial<VpcLinkFormValues>) => void;
}

function statusType(network: FieldsProps['network']): 'loading' | 'error' | 'finished' {
  if (network.isPending) return 'loading';
  return network.isError ? 'error' : 'finished';
}

function RestLinkFields({ values, errors, network, onChange }: FieldsProps) {
  const options = (network.data?.loadBalancers ?? [])
    .filter((loadBalancer) => loadBalancer.type === NETWORK_LOAD_BALANCER)
    .map((loadBalancer) => ({
      value: loadBalancer.arn,
      label: loadBalancer.name,
      description: loadBalancer.arn,
    }));
  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <>
            Description - <i>optional</i>
          </>
        }
        errorText={errors.description}
      >
        <Textarea
          value={values.description}
          ariaLabel="Description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField
        label="Target NLB"
        description="The network load balancer the VPC link sends requests to."
        errorText={errors.targetArn}
      >
        <Select
          selectedOption={options.find((option) => option.value === values.targetArn) ?? null}
          options={options}
          placeholder="Choose a network load balancer"
          ariaLabel="Target NLB"
          statusType={statusType(network)}
          loadingText="Loading load balancers"
          errorText="The load balancers could not be loaded."
          empty="No network load balancers. Create one in EC2 first."
          onChange={({ detail }) => onChange({ targetArn: detail.selectedOption.value ?? null })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function HttpLinkFields({ values, errors, network, onChange }: FieldsProps) {
  const subnets = (network.data?.subnets ?? []).map((subnet) => ({
    value: subnet.id,
    label: subnet.name ? `${subnet.id} (${subnet.name})` : subnet.id,
    description: [subnet.vpcId, subnet.availabilityZone].filter(Boolean).join(', '),
  }));
  const groups = (network.data?.securityGroups ?? []).map((group) => ({
    value: group.id,
    label: `${group.id} (${group.name})`,
    description: group.vpcId ?? undefined,
  }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Subnets"
        description="API Gateway reaches your VPC through network interfaces in these subnets."
        errorText={errors.subnetIds}
      >
        <Multiselect
          selectedOptions={subnets.filter((option) => values.subnetIds.includes(option.value))}
          options={subnets}
          placeholder="Choose subnets"
          ariaLabel="Subnets"
          statusType={statusType(network)}
          loadingText="Loading subnets"
          errorText="The subnets could not be loaded."
          empty="No subnets"
          onChange={({ detail }) =>
            onChange({ subnetIds: detail.selectedOptions.map((option) => option.value ?? '') })
          }
        />
      </FormField>
      <FormField
        label={
          <>
            Security groups - <i>optional</i>
          </>
        }
      >
        <Multiselect
          selectedOptions={groups.filter((option) =>
            values.securityGroupIds.includes(option.value),
          )}
          options={groups}
          placeholder="Choose security groups"
          ariaLabel="Security groups"
          statusType={statusType(network)}
          loadingText="Loading security groups"
          errorText="The security groups could not be loaded."
          empty="No security groups"
          onChange={({ detail }) =>
            onChange({
              securityGroupIds: detail.selectedOptions.map((option) => option.value ?? ''),
            })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

/** Built without a capture: the console's Create VPC link page for both API types. */
export function CreateVpcLinkPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-vpc-links-create-vpc-link-page');
  const network = useVpcLinkNetwork();
  const restLinks = useRestVpcLinks();
  const httpLinks = useHttpVpcLinks();
  const createRest = useCreateRestVpcLink();
  const createHttp = useCreateHttpVpcLink();
  const [values, setValues] = useState<VpcLinkFormValues>(createDefaultVpcLinkValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const takenNames = ((values.kind === 'rest' ? restLinks.data : httpLinks.data) ?? []).map(
    (link) => link.name,
  );
  const errors = validateVpcLink(values, takenNames);
  const shownErrors: VpcLinkFormErrors = hasSubmitted ? errors : { tags: [] };

  function change(changes: Partial<VpcLinkFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasVpcLinkErrors(errors)) return;
    const name = values.name.trim();
    const handlers = {
      onSuccess: () => {
        flash.reportSuccess(`Successfully created VPC link ${name}.`);
        navigate(apigatewayPaths.vpcLinks);
      },
      onError: (error: ApiError) => flash.reportFailure(error, 'Failed to create the VPC link'),
    };
    if (values.kind === 'rest') createRest.mutate(buildRestVpcLinkInput(values), handlers);
    else createHttp.mutate(buildHttpVpcLinkInput(values), handlers);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create VPC link</Header>}
        actions={
          <FormActions
            submitLabel="Create VPC link"
            isSubmitting={createRest.isPending || createHttp.isPending}
            onCancel={() => navigate(apigatewayPaths.vpcLinks)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">VPC link details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Choose a VPC link version">
                <Tiles
                  value={values.kind}
                  items={KIND_TILES}
                  ariaLabel="Choose a VPC link version"
                  onChange={({ detail }) => change({ kind: detail.value as VpcLinkKind })}
                />
              </FormField>
              <FormField label="Name" errorText={shownErrors.name}>
                <Input
                  value={values.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              {values.kind === 'rest' ? (
                <RestLinkFields
                  values={values}
                  errors={shownErrors}
                  network={network}
                  onChange={change}
                />
              ) : (
                <HttpLinkFields
                  values={values}
                  errors={shownErrors}
                  network={network}
                  onChange={change}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              keyErrors={shownErrors.tags}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
