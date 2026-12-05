import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Cards from '@cloudscape-design/components/cards';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { HomeHeader } from '../components/HomeHeader';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useRegion } from '../lightsail-queries';
import {
  isStateActionAllowed,
  startOrStop,
  stateActionLabel,
  useDatabaseStateActions,
} from './database-actions';
import { engineLabel, formatDatabasePlan, formatEngine } from './databases-format';
import { useDatabases } from './databases-queries';
import type { DatabaseSummary } from './databases-types';
import { DeleteDatabaseModal } from './DeleteDatabaseModal';

const RESOURCE_TYPE = 'database';

function searchableTexts(
  database: DatabaseSummary,
  regionDisplayName: string | undefined,
): string[] {
  return [
    database.name,
    RESOURCE_TYPE,
    engineLabel(database.engine),
    database.location.regionName,
    database.location.availabilityZone,
    displayLocation(database, regionDisplayName),
    ...database.tags.map(formatTag),
  ];
}

/** The Region's console name ("Virginia") once loaded, else its code. */
function displayLocation(database: DatabaseSummary, regionDisplayName: string | undefined): string {
  return formatLocation(database.location, regionDisplayName ?? database.location.regionName);
}

function matchCountText(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

function DatabasesEmptyState() {
  return (
    <Container>
      <Box textAlign="center" padding={{ vertical: 'l' }}>
        <SpaceBetween size="s">
          <Box variant="h2">You have no databases right now.</Box>
          <Box variant="p">Create a database and get started!</Box>
          <RouterLink href={lightsailPaths.createDatabase}>Create database</RouterLink>
        </SpaceBetween>
      </Box>
    </Container>
  );
}

interface DatabaseCardActionsProps {
  database: DatabaseSummary;
  onDelete: () => void;
}

/** The card's actions menu (built without a capture): Manage, Start or Stop, Reboot, Delete. */
function DatabaseCardActions({ database, onDelete }: DatabaseCardActionsProps) {
  const navigate = useNavigate();
  const stateActions = useDatabaseStateActions();
  const toggleAction = startOrStop(database.state);
  const items: ButtonDropdownProps.Item[] = [
    { id: 'manage', text: 'Manage' },
    {
      id: toggleAction,
      text: stateActionLabel(toggleAction),
      disabled: !isStateActionAllowed(toggleAction, database.state),
    },
    {
      id: 'reboot',
      text: stateActionLabel('reboot'),
      disabled: !isStateActionAllowed('reboot', database.state),
    },
    { id: 'delete', text: 'Delete' },
  ];

  function onItemClick(id: string): void {
    if (id === 'manage') navigate(lightsailPaths.database(database.name));
    else if (id === 'delete') onDelete();
    else if (id === 'start' || id === 'stop' || id === 'reboot') {
      stateActions.run(database.name, id);
    }
  }

  return (
    <ButtonDropdown
      variant="icon"
      ariaLabel={`Actions for ${database.name}`}
      items={items}
      loading={stateActions.isPending}
      onItemClick={({ detail }) => onItemClick(detail.id)}
    />
  );
}

/** The Databases page: the home-style header, then one card per database (built without a capture). */
export function DatabasesPage() {
  const [filterText, setFilterText] = useState('');
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const navigate = useNavigate();
  const databases = useDatabases();
  const region = useRegion();
  const regionDisplayName = region.data?.displayName;

  const allDatabases = databases.data ?? [];
  const visibleDatabases = allDatabases.filter((database) =>
    matchesFilter(filterText, searchableTexts(database, regionDisplayName)),
  );
  const hasDatabases = allDatabases.length > 0;

  function renderContent() {
    if (databases.error) {
      return (
        <ResourceErrorAlert
          error={databases.error}
          resourceLabel="databases"
          onRetry={() => void databases.refetch()}
        />
      );
    }
    if (databases.isPending) return <LoadingState text="Loading databases" />;
    if (!hasDatabases) return <DatabasesEmptyState />;
    return (
      <Cards
        items={visibleDatabases}
        trackBy="name"
        cardsPerRow={[{ cards: 1 }, { minWidth: 600, cards: 2 }, { minWidth: 1100, cards: 3 }]}
        cardDefinition={{
          header: (database) => (
            <Header
              variant="h2"
              actions={
                <DatabaseCardActions
                  database={database}
                  onDelete={() => setDeletingName(database.name)}
                />
              }
            >
              <RouterLink fontSize="heading-m" href={lightsailPaths.database(database.name)}>
                {database.name}
              </RouterLink>
            </Header>
          ),
          sections: [
            {
              id: 'engine',
              content: (database) => formatEngine(database.engine, database.engineVersion),
            },
            { id: 'plan', content: (database) => formatDatabasePlan(database) },
            {
              id: 'location',
              content: (database) => displayLocation(database, regionDisplayName),
            },
            {
              id: 'state',
              content: (database) => <ResourceStateIndicator state={database.state} />,
            },
          ],
        }}
        empty={
          <EmptyState
            title="No matches"
            description="No database matches the filter."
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
          countText={matchCountText(visibleDatabases.length)}
          actions={
            hasDatabases ? (
              <Button variant="primary" onClick={() => navigate(lightsailPaths.createDatabase)}>
                Create database
              </Button>
            ) : undefined
          }
        />
      }
    >
      {renderContent()}
      {deletingName !== null && (
        <DeleteDatabaseModal databaseName={deletingName} onClose={() => setDeletingName(null)} />
      )}
    </ContentLayout>
  );
}
