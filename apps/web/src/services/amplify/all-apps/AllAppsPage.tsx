import { Badge, Button, Flex, Heading, SearchField, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { useAmplifyApps } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import { AmplifyLayout, ErrorState, HEADING_FONT_SIZE, LoadingState } from '../ui';
import { AppCard } from './AppCard';
import { AppsLanding } from './AppsLanding';
import '../overview/overview.css';
import './all-apps.css';

/** The home of Amplify: the landing before the first app, then the app cards (01, 32, 34). */
export function AllAppsPage() {
  const apps = useAmplifyApps();
  return (
    <AmplifyLayout nav="none" breadcrumbs={[]}>
      {apps.isPending && <LoadingState text="Loading apps" />}
      {apps.isError && (
        <ErrorState
          heading="Failed to load apps"
          error={apps.error}
          onRetry={() => void apps.refetch()}
        />
      )}
      {apps.data && (apps.data.length === 0 ? <AppsLanding /> : <AppList apps={apps.data} />)}
    </AmplifyLayout>
  );
}

function byName(first: AmplifyApp, second: AmplifyApp): number {
  return first.name.localeCompare(second.name);
}

function AppList({ apps }: { apps: readonly AmplifyApp[] }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const shown = apps.filter((app) => app.name.toLowerCase().includes(query)).sort(byName);

  return (
    <div className="pg-amp-app-list">
      <Flex alignItems="center" gap="medium">
        <Flex alignItems="center" gap="small">
          <Heading level={1} fontSize={HEADING_FONT_SIZE[1]}>
            All apps
          </Heading>
          <Badge size="large" aria-label={`Apps count ${apps.length}`}>
            {apps.length}
          </Badge>
        </Flex>
        <SearchField
          label="Search"
          placeholder="Search..."
          hasSearchButton={false}
          hasSearchIcon
          name="q"
          flex="1"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
        <Button variation="primary" onClick={() => navigate(amplifyPaths.createSource)}>
          Create new app
        </Button>
      </Flex>
      {shown.length === 0 ? (
        <Text>No apps match your search.</Text>
      ) : (
        <div className="pg-amp-card-grid">
          {shown.map((app) => (
            <AppCard key={app.appId} app={app} />
          ))}
        </div>
      )}
    </div>
  );
}
