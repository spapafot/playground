import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Cards, { type CardsProps } from '@cloudscape-design/components/cards';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { HomeHeader } from '../components/HomeHeader';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useInstances, useRegion } from '../lightsail-queries';
import type { InstanceSummary } from '../lightsail-types';
import { DeleteInstanceModal, useRunInstanceAction } from './instance-actions';
import { formatBlueprint, formatPlan, orDash } from './instances-format';
import { isInstanceTransitional } from './instances-queries';
import type { InstanceAction } from './instances-types';

type CardActionId = 'connect' | 'manage' | InstanceAction | 'delete';

const RESOURCE_TYPE = 'instance';

function cardActions(instance: InstanceSummary): ButtonDropdownProps.Item[] {
  const isBusy = isInstanceTransitional(instance.state);
  const isStopped = instance.state === 'stopped';
  return [
    { id: 'connect', text: 'Connect' },
    { id: 'manage', text: 'Manage' },
    isStopped
      ? { id: 'start', text: 'Start' }
      : { id: 'stop', text: 'Stop', disabled: isBusy || instance.state !== 'running' },
    { id: 'reboot', text: 'Reboot', disabled: instance.state !== 'running' },
    { id: 'delete', text: 'Delete' },
  ];
}

function searchableTexts(instance: InstanceSummary, location: string): (string | null)[] {
  return [
    instance.name,
    location,
    instance.blueprintName,
    RESOURCE_TYPE,
    ...instance.tags.map(formatTag),
  ];
}

/**
 * The Instances page, Lightsail's home: the greeting and filter, then one card per instance
 * (built without a capture) or the captured empty state.
 */
export function InstancesPage() {
  const instances = useInstances();
  const region = useRegion();
  const navigate = useNavigate();
  const { run } = useRunInstanceAction();
  const [filterText, setFilterText] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const regionDisplayName = region.data?.displayName ?? region.data?.name ?? '';

  const locationOf = (instance: InstanceSummary) =>
    formatLocation(instance.location, regionDisplayName);
  const allInstances = instances.data ?? [];
  const shown = allInstances.filter((instance) =>
    matchesFilter(filterText, searchableTexts(instance, locationOf(instance))),
  );
  const hasInstances = allInstances.length > 0;

  function runCardAction(instance: InstanceSummary, actionId: CardActionId): void {
    if (actionId === 'connect') navigate(lightsailPaths.instance(instance.name, 'connect'));
    else if (actionId === 'manage') navigate(lightsailPaths.instance(instance.name));
    else if (actionId === 'delete') setDeleting(instance.name);
    else run(instance.name, actionId);
  }

  const cardDefinition: CardsProps.CardDefinition<InstanceSummary> = {
    header: (instance) => (
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <RouterLink href={lightsailPaths.instance(instance.name)} fontSize="heading-m">
          {instance.name}
        </RouterLink>
        <ButtonDropdown
          variant="icon"
          ariaLabel={`Actions for ${instance.name}`}
          items={cardActions(instance)}
          onItemClick={({ detail }) => runCardAction(instance, detail.id as CardActionId)}
        />
      </SpaceBetween>
    ),
    sections: [
      { id: 'blueprint', content: (instance) => formatBlueprint(instance) },
      { id: 'plan', content: (instance) => formatPlan(instance) },
      { id: 'location', content: (instance) => locationOf(instance) },
      { id: 'state', content: (instance) => <ResourceStateIndicator state={instance.state} /> },
      {
        id: 'addresses',
        content: (instance) => (
          <SpaceBetween size="xxs">
            <Box variant="small">Public IPv4: {orDash(instance.publicIpAddress)}</Box>
            <Box variant="small">IPv6: {orDash(instance.ipv6Addresses[0])}</Box>
          </SpaceBetween>
        ),
      },
    ],
  };

  function renderContent() {
    if (instances.error) {
      return (
        <ResourceErrorAlert
          error={instances.error}
          resourceLabel="instances"
          onRetry={() => void instances.refetch()}
        />
      );
    }
    if (!instances.isPending && !hasInstances) {
      return (
        <Container>
          <Box textAlign="center" padding={{ vertical: 'l' }}>
            <SpaceBetween size="s">
              <Box variant="h2">You have no instances</Box>
              <Box variant="p">Create an instance to get started with Lightsail</Box>
              <Button variant="primary" onClick={() => navigate(lightsailPaths.createInstance)}>
                Create instance
              </Button>
            </SpaceBetween>
          </Box>
        </Container>
      );
    }
    return (
      <Cards
        items={shown}
        cardDefinition={cardDefinition}
        trackBy="name"
        loading={instances.isPending}
        loadingText="Loading instances"
        cardsPerRow={[{ cards: 1 }, { minWidth: 600, cards: 2 }, { minWidth: 1000, cards: 3 }]}
        ariaLabels={{
          cardsLabel: 'Instances',
          itemSelectionLabel: () => '',
          selectionGroupLabel: '',
        }}
        empty={
          <EmptyState
            title="No matches"
            description="No instances match the filter."
            action={<Button onClick={() => setFilterText('')}>Clear filter</Button>}
          />
        }
      />
    );
  }

  return (
    <ContentLayout
      header={
        <HomeHeader
          filterText={filterText}
          onFilterChange={setFilterText}
          countText={`${shown.length} ${shown.length === 1 ? 'match' : 'matches'}`}
          actions={
            hasInstances ? (
              <Button variant="primary" onClick={() => navigate(lightsailPaths.createInstance)}>
                Create instance
              </Button>
            ) : undefined
          }
        />
      }
    >
      {renderContent()}
      <DeleteInstanceModal instanceName={deleting} onDismiss={() => setDeleting(null)} />
    </ContentLayout>
  );
}
