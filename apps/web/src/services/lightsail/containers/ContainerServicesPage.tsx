import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Cards, { type CardsProps } from '@cloudscape-design/components/cards';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { HomeHeader } from '../components/HomeHeader';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useContainerPowers, useRegion } from '../lightsail-queries';
import { DeleteContainerServiceModal, useSetServiceDisabled } from './container-service-actions';
import { formatCapacity } from './containers-format';
import { isContainerServiceTransitional, useContainerServices } from './containers-queries';
import type { ContainerServiceSummary } from './containers-types';

type CardActionId = 'manage' | 'disable' | 'enable' | 'delete';

const RESOURCE_TYPE = 'container service';
const DISABLED_STATE = 'DISABLED';

function cardActions(service: ContainerServiceSummary): ButtonDropdownProps.Item[] {
  const isBusy = isContainerServiceTransitional(service.state);
  return [
    { id: 'manage', text: 'Manage' },
    service.state === DISABLED_STATE
      ? { id: 'enable', text: 'Enable', disabled: isBusy }
      : { id: 'disable', text: 'Disable', disabled: isBusy },
    { id: 'delete', text: 'Delete' },
  ];
}

function searchableTexts(service: ContainerServiceSummary, location: string): (string | null)[] {
  return [service.name, location, RESOURCE_TYPE, ...service.tags.map(formatTag)];
}

/**
 * The Containers page: the greeting and filter, then one card per container service (built
 * without a capture) or the captured empty state.
 */
export function ContainerServicesPage() {
  const services = useContainerServices();
  const powers = useContainerPowers();
  const region = useRegion();
  const navigate = useNavigate();
  const { setDisabled } = useSetServiceDisabled();
  const [filterText, setFilterText] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const regionDisplayName = region.data?.displayName ?? region.data?.name ?? '';

  const locationOf = (service: ContainerServiceSummary) =>
    formatLocation(service.location, regionDisplayName);
  const allServices = services.data ?? [];
  const shown = allServices.filter((service) =>
    matchesFilter(filterText, searchableTexts(service, locationOf(service))),
  );
  const hasServices = allServices.length > 0;

  function runCardAction(service: ContainerServiceSummary, actionId: CardActionId): void {
    if (actionId === 'manage') navigate(lightsailPaths.containerService(service.name));
    else if (actionId === 'delete') setDeleting(service.name);
    else setDisabled(service.name, actionId === 'disable');
  }

  const cardDefinition: CardsProps.CardDefinition<ContainerServiceSummary> = {
    header: (service) => (
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <RouterLink href={lightsailPaths.containerService(service.name)} fontSize="heading-m">
          {service.name}
        </RouterLink>
        <ButtonDropdown
          variant="icon"
          ariaLabel={`Actions for ${service.name}`}
          items={cardActions(service)}
          onItemClick={({ detail }) => runCardAction(service, detail.id as CardActionId)}
        />
      </SpaceBetween>
    ),
    sections: [
      {
        id: 'capacity',
        content: (service) =>
          formatCapacity(
            service.power,
            service.scale,
            powers.data?.find((power) => power.name === service.power),
          ),
      },
      { id: 'location', content: (service) => locationOf(service) },
      { id: 'state', content: (service) => <ResourceStateIndicator state={service.state} /> },
      {
        id: 'domain',
        content: (service) => (
          <Box variant="small">
            Public domain: {service.url ? <Box variant="code">{service.url}</Box> : EMPTY_VALUE}
          </Box>
        ),
      },
    ],
  };

  function renderContent() {
    if (services.error) {
      return (
        <ResourceErrorAlert
          error={services.error}
          resourceLabel="container services"
          onRetry={() => void services.refetch()}
        />
      );
    }
    if (!services.isPending && !hasServices) {
      return (
        <Container>
          <Box textAlign="center" padding={{ vertical: 'l' }}>
            <SpaceBetween size="s">
              <Box variant="h2">You have no container services right now.</Box>
              <Box variant="p">
                A container service is a compute resource to which you can deploy containers.
                Containers are standard units of software that package code and dependencies so the
                applications run quickly and reliably from one computing environment to another.
              </Box>
              <Link
                variant="primary"
                href={lightsailPaths.createContainerService}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(lightsailPaths.createContainerService);
                }}
              >
                Create container service
              </Link>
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
        loading={services.isPending}
        loadingText="Loading container services"
        cardsPerRow={[{ cards: 1 }, { minWidth: 600, cards: 2 }, { minWidth: 1000, cards: 3 }]}
        ariaLabels={{
          cardsLabel: 'Container services',
          itemSelectionLabel: () => '',
          selectionGroupLabel: '',
        }}
        empty={
          <EmptyState
            title="No matches"
            description="No container services match the filter."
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
            hasServices ? (
              <Button
                variant="primary"
                onClick={() => navigate(lightsailPaths.createContainerService)}
              >
                Create container service
              </Button>
            ) : undefined
          }
        />
      }
    >
      {renderContent()}
      <DeleteContainerServiceModal serviceName={deleting} onDismiss={() => setDeleting(null)} />
    </ContentLayout>
  );
}
