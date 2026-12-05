import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { toVpcOption } from '../../ec2/components/VpcSelect';
import { useVpcs } from '../../ec2/shared/network-queries';
import { isMissingResource } from '../components/missing-resource';
import { vpcPaths } from '../vpc-paths';
import {
  useAttachInternetGateway,
  useInternetGateway,
  useInternetGateways,
} from './internet-gateways-queries';

const SELECT_ID = 'attach-internet-gateway-vpc';

/** The VPCs that can take the gateway: the emulator allows one internet gateway per VPC. */
function useAvailableVpcOptions() {
  const vpcs = useVpcs();
  const gateways = useInternetGateways();
  const takenVpcIds = new Set(
    (gateways.data ?? []).flatMap((gateway) => (gateway.vpcId ? [gateway.vpcId] : [])),
  );
  const options: SelectProps.Option[] = (vpcs.data ?? [])
    .filter((vpc) => !takenVpcIds.has(vpc.vpcId))
    .map(toVpcOption);
  const status = {
    isPending: vpcs.isPending || gateways.isPending,
    error: vpcs.error ?? gateways.error,
    refetch: () => Promise.all([vpcs.refetch(), gateways.refetch()]),
  };
  return { options, statusProps: lookupStatusProps(status, 'Loading VPCs') };
}

export function AttachInternetGatewayPage() {
  const { internetGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const gateway = useInternetGateway(internetGatewayId);
  const attach = useAttachInternetGateway();
  const { options, statusProps } = useAvailableVpcOptions();
  const [vpcId, setVpcId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const attachedVpcId = gateway.data?.vpcId ?? null;
  const vpcError = hasSubmitted && !vpcId ? 'Select a VPC.' : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!vpcId || attachedVpcId) return;
    attach.mutate(
      { internetGatewayId, vpcId },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Internet gateway ${internetGatewayId} successfully attached to ${vpcId}`,
          });
          navigate(vpcPaths.internetGateway(internetGatewayId));
        },
        onError: (error) => reportError(error, 'Failed to attach internet gateway'),
      },
    );
  }

  if (isMissingResource(gateway.error)) {
    return (
      <NotFoundState
        title="Internet gateway not found"
        message={`The internet gateway ${internetGatewayId} does not exist in this Region.`}
        backHref={vpcPaths.internetGateways}
        backText="Back to Internet gateways"
      />
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{`Attach to VPC (${internetGatewayId})`}</Header>}
        actions={
          <FormActions
            submitLabel="Attach internet gateway"
            isSubmitting={attach.isPending}
            isSubmitDisabled={attachedVpcId !== null}
            onCancel={() => navigate(vpcPaths.internetGateway(internetGatewayId))}
          />
        }
      >
        <SpaceBetween size="l">
          {gateway.error && (
            <ResourceErrorAlert
              error={gateway.error}
              resourceLabel="internet gateway"
              onRetry={() => void gateway.refetch()}
            />
          )}
          {gateway.isPending && <LoadingState text="Loading internet gateway" />}
          {attachedVpcId && (
            <Alert type="info">
              {`This internet gateway is already attached to ${attachedVpcId}. Detach it before you attach it to another VPC.`}
            </Alert>
          )}
          <Container
            header={
              <Header
                variant="h2"
                description="Attach an internet gateway to a VPC to enable the VPC to communicate with the internet. Specify the VPC to attach below."
              >
                VPC
              </Header>
            }
          >
            <FormField label="Available VPCs" controlId={SELECT_ID} errorText={vpcError}>
              <Select
                controlId={SELECT_ID}
                placeholder="Select a VPC"
                filteringType="auto"
                empty="No VPCs without an internet gateway"
                disabled={attachedVpcId !== null}
                invalid={vpcError !== undefined}
                options={options}
                selectedOption={options.find((option) => option.value === vpcId) ?? null}
                onChange={({ detail }) => setVpcId(detail.selectedOption.value ?? null)}
                {...statusProps}
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
