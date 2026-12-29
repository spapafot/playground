import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { suggestRoleName } from '../../../components/service-role';
import { formatValue } from '../../ec2/ec2-format';
import { useNetworkInterfaces } from '../../ec2/network-interfaces/network-interfaces-queries';
import { useSubnets, useVpcs } from '../../ec2/shared/network-queries';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useNameAndTags } from '../components/use-name-and-tags';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useTransitGateways } from '../transit-gateways/transit-gateways-queries';
import {
  createFlowLogDraft,
  type FlowLogDraft,
  toCreateFlowLogInput,
  validateFlowLog,
} from './flow-log-form';
import { readResourceIds, resourceKindOf } from './flow-log-resources';
import { FlowLogDestinationFields } from './FlowLogDestinationFields';
import type { FlowLogInterval, FlowLogTrafficType } from './flow-logs-api';
import { useCreateFlowLog } from './flow-logs-queries';
import { LogRecordFormatContainer } from './LogRecordFormatContainer';

const ROLE_NAME_PREFIX = 'PlaygroundVpcFlowLogsRole';

const TRAFFIC_ITEMS: Array<{ value: FlowLogTrafficType; label: string }> = [
  { value: 'ACCEPT', label: 'Accept' },
  { value: 'REJECT', label: 'Reject' },
  { value: 'ALL', label: 'All' },
];
const INTERVAL_ITEMS: Array<{ value: string; label: string }> = [
  { value: '600', label: '10 minutes' },
  { value: '60', label: '1 minute' },
];

interface FlowLogResource {
  id: string;
  name: string | null;
  state: string | null;
}

interface CreateFlowLogFormProps {
  resources: readonly FlowLogResource[];
  isTransitGateway: boolean;
  /** Where the form goes when it closes: the resource's tab, or the list for several. */
  returnPath: string;
}

function CreateFlowLogForm({ resources, isTransitGateway, returnPath }: CreateFlowLogFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('vpc-create-flow-log');
  const createFlowLog = useCreateFlowLog();
  const nameAndTags = useNameAndTags();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [draft, setDraft] = useState<FlowLogDraft>(() =>
    createFlowLogDraft(defaultRoleName, isTransitGateway),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateFlowLog(draft);
  const shownErrors = hasSubmitted ? errors : {};
  const resourceIds = resources.map((resource) => resource.id);

  const update = (changes: Partial<FlowLogDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (createFlowLog.isPending || !nameAndTags.isValid) return;
    if (Object.values(errors).some(Boolean)) return;
    createFlowLog.mutate(toCreateFlowLogInput(draft, resourceIds, nameAndTags.toInput()), {
      onSuccess: (flowLogIds) => {
        flash.reportSuccess(
          flowLogIds.length === 1
            ? `Flow log ${flowLogIds[0]} was created.`
            : `${flowLogIds.length} flow logs were created.`,
        );
        navigate(returnPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to create flow log'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create flow log" />}
            description={
              isTransitGateway
                ? 'Flow logs capture the IP traffic that a transit gateway carries.'
                : 'Flow logs capture the IP traffic of a network interface, or of all those in a subnet or a VPC.'
            }
          >
            Create flow log
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create flow log"
            isSubmitting={createFlowLog.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Table
            items={resources}
            trackBy="id"
            columnDefinitions={[
              { id: 'name', header: 'Name', cell: (resource) => formatValue(resource.name) },
              {
                id: 'id',
                header: 'Resource ID',
                cell: (resource) => resource.id,
                isRowHeader: true,
              },
              {
                id: 'state',
                header: 'State',
                cell: (resource) => <VpcStateIndicator state={resource.state} />,
              },
            ]}
            header={
              <Header variant="h2" counter={`(${resources.length})`}>
                Selected resources
              </Header>
            }
          />
          <Container header={<Header variant="h2">Flow log settings</Header>}>
            <SpaceBetween size="l">
              <NameTagField
                form={nameAndTags}
                showErrors={hasSubmitted}
                placeholder="my-flow-log-01"
              />
              {!isTransitGateway && (
                <FormField label="Filter" description="The type of traffic to capture.">
                  <RadioGroup
                    value={draft.trafficType}
                    items={TRAFFIC_ITEMS}
                    onChange={({ detail }) =>
                      update({ trafficType: detail.value as FlowLogTrafficType })
                    }
                  />
                </FormField>
              )}
              <FormField
                label="Maximum aggregation interval"
                description="The longest time during which a flow is captured into one record."
              >
                {isTransitGateway ? (
                  '1 minute'
                ) : (
                  <RadioGroup
                    value={String(draft.maxAggregationInterval)}
                    items={INTERVAL_ITEMS}
                    onChange={({ detail }) =>
                      update({ maxAggregationInterval: Number(detail.value) as FlowLogInterval })
                    }
                  />
                )}
              </FormField>
              <FlowLogDestinationFields
                draft={draft}
                errors={shownErrors}
                defaultRoleName={defaultRoleName}
                onChange={update}
              />
            </SpaceBetween>
          </Container>
          <LogRecordFormatContainer
            draft={draft}
            isTransitGateway={isTransitGateway}
            errorText={shownErrors.fields}
            onChange={update}
          />
          <TagsContainer form={nameAndTags} showErrors={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** The resources of the URL, found in the list of their kind. */
function useFlowLogResources(resourceIds: readonly string[]) {
  const kind = resourceKindOf(resourceIds);
  const vpcs = useVpcs();
  const subnets = useSubnets();
  const networkInterfaces = useNetworkInterfaces({ enabled: kind.id === 'network-interface' });
  const transitGateways = useTransitGateways({ enabled: kind.id === 'transit-gateway' });
  const sources = {
    vpc: {
      query: vpcs,
      candidates: vpcs.data?.map((vpc) => ({ ...vpc, id: vpc.vpcId })),
    },
    subnet: {
      query: subnets,
      candidates: subnets.data?.map((subnet) => ({ ...subnet, id: subnet.subnetId })),
    },
    'network-interface': {
      query: networkInterfaces,
      candidates: networkInterfaces.data?.map(({ networkInterfaceId, name, status }) => ({
        id: networkInterfaceId,
        name,
        state: status,
      })),
    },
    'transit-gateway': {
      query: transitGateways,
      candidates: transitGateways.data?.map((gateway) => ({
        ...gateway,
        id: gateway.transitGatewayId,
      })),
    },
  };
  const { query, candidates = [] } = sources[kind.id];
  return {
    kind,
    query,
    resources: candidates.filter(({ id }: FlowLogResource) => resourceIds.includes(id)),
  };
}

export function CreateFlowLogPage() {
  const [searchParams] = useSearchParams();
  const resourceIds = readResourceIds(searchParams);
  const { kind, query, resources } = useFlowLogResources(resourceIds);
  const [firstId = ''] = resourceIds;

  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={kind.label}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (query.isPending) return <LoadingState text="Loading resources" />;
  if (resources.length === 0 || resources.length < resourceIds.length) {
    return (
      <NotFoundState
        title="Resource not found"
        message="Create a flow log from the Actions menu of a VPC, a subnet, a network interface or a transit gateway of this Region."
        backHref={kind.listPath}
        backText={`Back to ${kind.listTitle}`}
      />
    );
  }
  return (
    <CreateFlowLogForm
      resources={resources}
      isTransitGateway={kind.isTransitGateway}
      returnPath={resources.length === 1 ? kind.flowLogsPath(firstId) : kind.listPath}
    />
  );
}
