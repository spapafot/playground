import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { vpcPaths } from '../vpc-paths';
import { formatIdWithName } from '../vpc-format';
import { useAttachVpcInternetGateway, useInternetGatewayOptions, useVpc } from './vpcs-queries';

const ATTACH_LABEL = 'Attach internet gateway';

function AttachForm({ vpcId }: { vpcId: string }) {
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-attach-internet-gateway-${vpcId}`);
  const gateways = useInternetGatewayOptions();
  const attach = useAttachVpcInternetGateway();
  const [internetGatewayId, setInternetGatewayId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const attached = gateways.data?.find((gateway) => gateway.vpcId === vpcId);
  const options: SelectProps.Option[] = (gateways.data ?? [])
    .filter((gateway) => gateway.state === 'detached')
    .map((gateway) => ({
      value: gateway.internetGatewayId,
      label: formatIdWithName(gateway.internetGatewayId, gateway.name),
    }));
  const detailsPath = vpcPaths.vpc(vpcId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!internetGatewayId || attached) return;
    attach.mutate(
      { internetGatewayId, vpcId },
      {
        onSuccess: () => {
          flash.reportSuccess(
            `Internet gateway ${internetGatewayId} successfully attached to ${vpcId}`,
          );
          navigate(detailsPath);
        },
        onError: (error) => flash.reportFailure(error, `Failed to attach ${internetGatewayId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel={ATTACH_LABEL}
            isSubmitting={attach.isPending}
            isSubmitDisabled={attached !== undefined}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {gateways.error && (
            <ResourceErrorAlert
              error={gateways.error}
              resourceLabel="internet gateways"
              onRetry={() => void gateways.refetch()}
            />
          )}
          {attached && (
            <Alert type="info" header="This VPC already has an internet gateway">
              {`${attached.internetGatewayId} is attached to ${vpcId}. A VPC can have one internet gateway.`}
            </Alert>
          )}
          <Container header={<Header variant="h2">VPC</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs columns={1} items={[{ label: 'VPC ID', value: vpcId }]} />
              <FormField
                label="Internet gateway"
                controlId="vpc-attach-internet-gateway"
                errorText={
                  hasSubmitted && !internetGatewayId ? 'Select an internet gateway.' : undefined
                }
                constraintText={
                  <>
                    Only detached internet gateways are listed.{' '}
                    <RouterLink href={vpcPaths.createInternetGateway}>
                      Create internet gateway
                    </RouterLink>
                  </>
                }
              >
                <Select
                  controlId="vpc-attach-internet-gateway"
                  placeholder="Select an internet gateway"
                  disabled={attached !== undefined}
                  options={options}
                  selectedOption={
                    options.find((option) => option.value === internetGatewayId) ?? null
                  }
                  onChange={({ detail }) =>
                    setInternetGatewayId(detail.selectedOption.value ?? null)
                  }
                  empty="No detached internet gateways"
                  statusType={gateways.isPending ? 'loading' : 'finished'}
                  loadingText="Loading internet gateways"
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Attach internet gateway, opened from a VPC (built without a capture). */
export function AttachVpcInternetGatewayPage() {
  const { vpcId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={vpcId}
      heading={ATTACH_LABEL}
      resourceType="VPC"
      query={useVpc(vpcId)}
      listHref={vpcPaths.vpcs}
      listTitle="Your VPCs"
    >
      {() => <AttachForm vpcId={vpcId} />}
    </ResourceDetailLayout>
  );
}
