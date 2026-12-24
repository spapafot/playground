import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { requestTypeOf, stateLabel } from './spot-request-rules';
import type { SpotRequest } from './spot-request-types';
import { spotRequestPaths } from './spot-requests-paths';
import { useSpotRequests } from './spot-requests-queries';
import { useSpotRequestActions } from './use-spot-request-actions';

function SpotListActions({ selected }: { selected: SpotRequest | undefined }) {
  const navigate = useNavigate();
  const actions = useSpotRequestActions(selected);

  function follow(action: string): void {
    if (action === 'score') navigate(spotRequestPaths.placementScore);
    else actions.open(action);
  }

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button onClick={() => navigate(spotRequestPaths.pricingHistory)}>Pricing history</Button>
        <ButtonDropdown
          items={[{ id: 'score', text: 'Calculate Spot Placement Score' }, ...actions.items]}
          onItemClick={({ detail }) => follow(detail.id)}
        >
          Actions
        </ButtonDropdown>
        <Button variant="primary" onClick={() => navigate(spotRequestPaths.createFleet())}>
          Create Spot Fleet request
        </Button>
      </SpaceBetween>
      {actions.modal}
    </>
  );
}

/** The console shows how full a fleet is, and the instance of a single request. */
function Capacity({ request }: { request: SpotRequest }) {
  if (request.fleet) {
    return <>{`${request.fleet.fulfilledCapacity} of ${request.fleet.targetCapacity}`}</>;
  }
  const instanceId = request.instance?.instanceId;
  if (!instanceId) return <>-</>;
  return <RouterLink href={ec2Paths.instance(instanceId)}>{instanceId}</RouterLink>;
}

function byCreatedTime(a: SpotRequest, b: SpotRequest): number {
  return (a.createdTime ?? '').localeCompare(b.createdTime ?? '');
}

export function SpotRequestListPage() {
  const navigate = useNavigate();
  const requests = useSpotRequests();

  return (
    <ResourceTable
      title="Spot Requests"
      query={requests}
      info={<InfoLink topic="Spot Requests" />}
      isSelectable
      // Cancelled requests stay listed, so the ones that matter are the newest
      defaultSorting={{ columnId: 'created', isDescending: true }}
      getKey={(request) => request.requestId}
      getName={(request) => request.requestId}
      getSearchTexts={(request) =>
        [
          request.requestId,
          request.name,
          requestTypeOf(request),
          request.state,
          request.statusCode,
          request.persistence,
          request.instance?.instanceId,
          ...request.instanceTypes,
          ...request.tags.flatMap((tag) => [tag.key, tag.value]),
        ].filter((text): text is string => Boolean(text))
      }
      emptyTitle="No Spot Requests"
      emptyDescription="You currently have no Spot Fleet requests in this Region."
      emptyAction={
        <Button onClick={() => navigate(spotRequestPaths.createFleet())}>
          Create Spot Fleet request
        </Button>
      }
      renderActions={(selected) => <SpotListActions selected={selected} />}
      columnDefinitions={[
        {
          id: 'id',
          header: 'Request ID',
          cell: (request) => (
            <RouterLink href={spotRequestPaths.detail(request.requestId)}>
              {request.requestId}
            </RouterLink>
          ),
          sortingField: 'requestId',
          isRowHeader: true,
          minWidth: 370,
        },
        {
          id: 'type',
          header: 'Request type',
          cell: requestTypeOf,
          sortingComparator: (a, b) => requestTypeOf(a).localeCompare(requestTypeOf(b)),
          minWidth: 130,
        },
        {
          id: 'instanceType',
          header: 'Instance type',
          cell: (request) => formatValue(request.instanceTypes.join(', ')),
          minWidth: 160,
        },
        {
          id: 'state',
          header: 'State',
          cell: (request) => (
            <Ec2StateIndicator state={request.state} label={stateLabel(request.state)} />
          ),
          sortingField: 'state',
          minWidth: 130,
        },
        {
          id: 'capacity',
          header: 'Capacity',
          cell: (request) => <Capacity request={request} />,
          minWidth: 190,
        },
        {
          id: 'status',
          header: 'Status',
          cell: (request) => formatValue(request.statusCode),
          sortingField: 'statusCode',
          minWidth: 200,
        },
        {
          id: 'persistence',
          header: 'Persistence',
          cell: (request) => formatValue(request.persistence),
          sortingField: 'persistence',
          minWidth: 130,
        },
        {
          id: 'created',
          header: 'Created',
          cell: (request) => formatListDate(request.createdTime),
          sortingComparator: byCreatedTime,
          minWidth: 200,
        },
      ]}
    />
  );
}
