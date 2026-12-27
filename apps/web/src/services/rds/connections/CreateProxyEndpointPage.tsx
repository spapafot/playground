import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { useSubnets } from '../../ec2/shared/network-queries';
import { rdsPaths } from '../rds-paths';
import { identifierError } from './connections-format';
import { useCreateProxyEndpoint, useProxy, useTargets } from './connections-queries';
import type { Proxy, ProxyEndpointRole } from './connections-types';
import { SubnetMultiselect } from './proxies/SubnetMultiselect';
import { hasOnlyInstances, PROXY_ENDPOINT_NAME_MAX } from './proxy-endpoints/proxy-endpoint-form';

/** Create proxy endpoint (built without a capture, from the console's documentation). */
export function CreateProxyEndpointPage() {
  const { name = '' } = useParams();
  const proxy = useProxy(name);
  const openedWith = freshData(proxy);

  if (isNotFound(proxy.error)) {
    return (
      <NotFoundState
        title="Proxy not found"
        message={`The proxy ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.proxies}
        backText="Go to proxies"
      />
    );
  }
  if (proxy.error) {
    return (
      <ResourceErrorAlert
        error={proxy.error}
        resourceLabel="proxy"
        onRetry={() => void proxy.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading proxy" />;
  return <CreateEndpointForm proxy={openedWith} />;
}

interface EndpointNetwork {
  vpcId: string | null;
  /** Null until the user changes them: then every subnet of the chosen VPC is used. */
  subnetIds: string[] | null;
  securityGroupIds: string[];
}

function CreateEndpointForm({ proxy }: { proxy: Proxy }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEndpoint = useCreateProxyEndpoint(proxy.name);
  const targets = useTargets(proxy.name);
  const [name, setName] = useState('');
  const [targetRole, setTargetRole] = useState<ProxyEndpointRole>('READ_WRITE');
  const [network, setNetwork] = useState<EndpointNetwork>({
    vpcId: proxy.vpcId,
    subnetIds: proxy.subnetIds,
    securityGroupIds: proxy.securityGroupIds,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const subnets = useSubnets(network.vpcId ?? undefined);
  const vpcSubnets = (subnets.data ?? []).filter((subnet) => subnet.vpcId === network.vpcId);
  const vpcSubnetIds = vpcSubnets.map((subnet) => subnet.subnetId);
  // A subnet of the proxy that is gone cannot be shown, so it is not sent either
  const subnetIds = network.subnetIds?.filter((id) => vpcSubnetIds.includes(id)) ?? vpcSubnetIds;
  const hasNoReader = hasOnlyInstances(targets.data ?? []);
  const nameError = identifierError(name, PROXY_ENDPOINT_NAME_MAX, 'proxy endpoint name');
  const subnetsError = subnetIds.length > 0 ? null : 'Choose at least one subnet.';

  function chooseVpc(vpcId: string): void {
    // The subnets and groups of another VPC do not fit
    setNetwork(
      vpcId === proxy.vpcId
        ? { vpcId, subnetIds: proxy.subnetIds, securityGroupIds: proxy.securityGroupIds }
        : { vpcId, subnetIds: null, securityGroupIds: [] },
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || subnetsError) return;
    createEndpoint.mutate(
      { name, targetRole, subnetIds, securityGroupIds: network.securityGroupIds },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created proxy endpoint ${name}.` });
          navigate(rdsPaths.proxy(proxy.name));
        },
        onError: (error) => reportError(error, 'Failed to create proxy endpoint'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={`Another address through which applications connect to the proxy ${proxy.name}.`}
          >
            Create proxy endpoint
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create proxy endpoint"
            isSubmitting={createEndpoint.isPending}
            onCancel={() => navigate(rdsPaths.proxy(proxy.name))}
          />
        }
      >
        <Container header={<Header variant="h2">Proxy endpoint configuration</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Proxy endpoint name"
              constraintText="1 to 63 letters, digits or hyphens. The first character must be a letter."
              errorText={hasSubmitted ? nameError : undefined}
            >
              <Input value={name} onChange={({ detail }) => setName(detail.value)} />
            </FormField>
            <FormField label="Target role">
              <RadioGroup
                value={targetRole}
                onChange={({ detail }) => setTargetRole(detail.value as ProxyEndpointRole)}
                items={[
                  {
                    value: 'READ_WRITE',
                    label: 'Read/write',
                    description: 'Connects to the writer, for any kind of statement.',
                  },
                  {
                    value: 'READ_ONLY',
                    label: 'Read only',
                    description: hasNoReader
                      ? 'The proxy connects to a DB instance, which has no reader.'
                      : 'Connects to the readers of the cluster, for queries only.',
                    disabled: hasNoReader,
                  },
                ]}
              />
            </FormField>
            <FormField
              label="Virtual Private Cloud (VPC)"
              description="Choose another VPC than the one of the proxy to connect from the resources there."
            >
              <VpcSelect
                ariaLabel="Virtual Private Cloud (VPC)"
                selectedVpcId={network.vpcId}
                onChange={chooseVpc}
              />
            </FormField>
            <FormField
              label="Subnets"
              description="Remove subnets to limit the addresses that can reach the endpoint."
              errorText={hasSubmitted ? subnetsError : undefined}
            >
              <SubnetMultiselect
                subnets={{
                  all: vpcSubnets,
                  selectedIds: subnetIds,
                  isLoading: subnets.isPending,
                }}
                onChange={(chosenIds) => setNetwork({ ...network, subnetIds: chosenIds })}
              />
            </FormField>
            <FormField
              label="VPC security group"
              description="Choose the security groups that allow connections to the endpoint. Without one, RDS uses the default group of the VPC."
            >
              <SecurityGroupMultiselect
                ariaLabel="VPC security group"
                vpcId={network.vpcId ?? undefined}
                selectedGroupIds={network.securityGroupIds}
                onChange={(securityGroupIds) => setNetwork({ ...network, securityGroupIds })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
