import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatListDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { allocationLabel, isBelowTarget, requestTypeOf, stateLabel } from './spot-request-rules';
import type { SpotFleetSettings, SpotInstanceSettings, SpotRequest } from './spot-request-types';
import { spotRequestPaths } from './spot-requests-paths';
import {
  useSpotFleetHistory,
  useSpotFleetInstances,
  useSpotRequest,
} from './spot-requests-queries';
import { useSpotRequestActions } from './use-spot-request-actions';

const SUMMARY_COLUMNS = 4;

function links(ids: readonly string[], toPath: (id: string) => string): ReactNode {
  if (ids.length === 0) return '-';
  return (
    <SpaceBetween size="xxs">
      {ids.map((id) => (
        <RouterLink key={id} href={toPath(id)}>
          {id}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

function fleetItems(fleet: SpotFleetSettings): KeyValuePairsProps.Item[] {
  return [
    { label: 'Total target capacity', value: fleet.targetCapacity },
    { label: 'Fulfilled capacity', value: fleet.fulfilledCapacity },
    { label: 'Allocation strategy', value: formatValue(allocationLabel(fleet.allocationStrategy)) },
    { label: 'IAM fleet role', value: formatValue(fleet.iamFleetRole) },
    {
      label: 'Launch template',
      value: links(
        fleet.launchTemplates.map((template) => template.launchTemplateId),
        ec2Paths.launchTemplate,
      ),
    },
    {
      label: 'Launch template version',
      value: formatValue(fleet.launchTemplates.map((template) => template.version).join(', ')),
    },
    { label: 'AMI ID', value: links(fleet.imageIds, ec2Paths.ami) },
    { label: 'Subnets', value: formatValue(fleet.subnetIds.join(', ')) },
    { label: 'Request valid from', value: formatDetailDate(fleet.validFrom) },
    { label: 'Request valid until', value: formatDetailDate(fleet.validUntil) },
    {
      label: 'Terminate instances at expiration',
      value: fleet.terminateOnExpiry ? 'Yes' : 'No',
    },
    { label: 'Maximum cost per hour (USD)', value: formatValue(fleet.maxTotalPrice) },
  ];
}

function instanceItems(instance: SpotInstanceSettings): KeyValuePairsProps.Item[] {
  return [
    {
      label: 'Instance ID',
      value: links(instance.instanceId ? [instance.instanceId] : [], ec2Paths.instance),
    },
    { label: 'AMI ID', value: links(instance.imageId ? [instance.imageId] : [], ec2Paths.ami) },
    { label: 'Availability Zone', value: formatValue(instance.availabilityZone) },
    { label: 'Platform', value: formatValue(instance.platform) },
    { label: 'Maximum price per hour (USD)', value: formatValue(instance.maxPrice) },
    { label: 'Request valid until', value: formatDetailDate(instance.validUntil) },
  ];
}

function Description({ request }: { request: SpotRequest }) {
  return (
    <Container header={<Header variant="h2">Description</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          {
            label: 'Request ID',
            value: <CopyableValue label="Request ID" value={request.requestId} />,
          },
          { label: 'Request type', value: requestTypeOf(request) },
          {
            label: 'State',
            value: <Ec2StateIndicator state={request.state} label={stateLabel(request.state)} />,
          },
          { label: 'Status', value: formatValue(request.statusCode) },
          { label: 'Status message', value: formatValue(request.statusMessage) },
          { label: 'Persistence', value: formatValue(request.persistence) },
          { label: 'Instance type', value: formatValue(request.instanceTypes.join(', ')) },
          { label: 'Interruption behavior', value: formatValue(request.interruptionBehavior) },
          { label: 'Created', value: formatDetailDate(request.createdTime) },
          ...(request.fleet ? fleetItems(request.fleet) : []),
          ...(request.instance ? instanceItems(request.instance) : []),
        ]}
      />
    </Container>
  );
}

function FleetInstances({ fleet }: { fleet: SpotRequest }) {
  const instances = useSpotFleetInstances(fleet);
  return (
    <ResourceTable
      variant="container"
      title="Instances"
      query={instances}
      getKey={(instance) => instance.instanceId}
      getName={(instance) => instance.instanceId}
      getSearchTexts={(instance) =>
        [instance.instanceId, instance.instanceType, instance.spotRequestId].filter(
          (text): text is string => Boolean(text),
        )
      }
      emptyTitle="No instances"
      emptyDescription="The fleet has no running instances."
      columnDefinitions={[
        {
          id: 'id',
          header: 'Instance ID',
          cell: (instance) => (
            <RouterLink href={ec2Paths.instance(instance.instanceId)}>
              {instance.instanceId}
            </RouterLink>
          ),
          sortingField: 'instanceId',
          isRowHeader: true,
        },
        {
          id: 'type',
          header: 'Instance type',
          cell: (instance) => formatValue(instance.instanceType),
          sortingField: 'instanceType',
        },
        {
          id: 'request',
          header: 'Spot request ID',
          cell: (instance) =>
            links(instance.spotRequestId ? [instance.spotRequestId] : [], spotRequestPaths.detail),
        },
        {
          id: 'health',
          header: 'Health',
          cell: (instance) => <Ec2StateIndicator state={instance.health} />,
        },
      ]}
    />
  );
}

/** The API sends the newest event first; events of one moment keep that order. */
function byAge(a: { key: string }, b: { key: string }): number {
  return Number(b.key) - Number(a.key);
}

function FleetHistory({ fleet }: { fleet: SpotRequest }) {
  const history = useSpotFleetHistory(fleet);
  // The events have no ID of their own; their order never changes
  const data = history.data?.map((event, index) => ({ ...event, key: String(index) }));
  return (
    <ResourceTable
      variant="container"
      title="History"
      query={{ ...history, data }}
      getKey={(event) => event.key}
      getName={(event) => event.eventSubType ?? event.key}
      getSearchTexts={(event) =>
        [event.eventType, event.eventSubType, event.instanceId].filter((text): text is string =>
          Boolean(text),
        )
      }
      defaultSorting={{ columnId: 'time', isDescending: true }}
      emptyTitle="No events"
      emptyDescription="Nothing has happened to the fleet yet."
      columnDefinitions={[
        {
          id: 'time',
          header: 'Timestamp',
          cell: (event) => formatListDate(event.timestamp),
          sortingComparator: byAge,
        },
        { id: 'type', header: 'Event type', cell: (event) => formatValue(event.eventType) },
        {
          id: 'status',
          header: 'Status',
          cell: (event) => formatValue(event.eventSubType),
          isRowHeader: true,
        },
        {
          id: 'instance',
          header: 'Instance ID',
          cell: (event) => links(event.instanceId ? [event.instanceId] : [], ec2Paths.instance),
        },
        {
          id: 'description',
          header: 'Description',
          cell: (event) => formatValue(event.description),
        },
      ]}
    />
  );
}

export function SpotRequestDetailPage() {
  const { requestId = '' } = useParams();
  const { data: request, error, isPending, isFetching, refetch } = useSpotRequest(requestId);
  const actions = useSpotRequestActions(request);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Spot request not found"
        message={`The Spot request ${requestId} does not exist in this Region.`}
        backHref={spotRequestPaths.list}
        backText="Back to Spot Requests"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Spot request" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Spot request"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <ButtonDropdown
                items={actions.items.filter((item) => item.id !== 'view')}
                onItemClick={({ detail }) => actions.open(detail.id)}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          {requestId}
        </Header>
      }
    >
      {isPending && <LoadingState text="Loading Spot request" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Spot request"
          onRetry={() => void refetch()}
        />
      )}
      {request && (
        <SpaceBetween size="l">
          {isBelowTarget(request) && (
            <Alert type="info" header="The fleet is below its target capacity">
              The emulator does not replace instances that end. Choose Actions, Modify target
              capacity and submit the same number to fill the fleet again.
            </Alert>
          )}
          <Tabs
            tabs={[
              {
                id: 'description',
                label: 'Description',
                content: <Description request={request} />,
              },
              ...(request.fleet
                ? [
                    {
                      id: 'instances',
                      label: 'Instances',
                      content: <FleetInstances fleet={request} />,
                    },
                    {
                      id: 'history',
                      label: 'History',
                      content: <FleetHistory fleet={request} />,
                    },
                  ]
                : []),
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTable
                    tags={Object.fromEntries(request.tags.map((tag) => [tag.key, tag.value]))}
                    actions={<Button onClick={() => actions.open('tags')}>Manage tags</Button>}
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
      {actions.modal}
    </ContentLayout>
  );
}
