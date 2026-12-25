import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { cognitoPaths } from '../../cognito-paths';
import { DeleteIdentityPoolModal } from '../DeleteIdentityPoolModal';
import type { IdentityPoolDetail } from '../identity-pool-types';
import { IDENTITY_POOL_TABS } from '../identity-pools-paths';
import { IdentityBrowserTab } from './IdentityBrowserTab';
import { IdentityPoolContent } from './IdentityPoolContent';
import { PropertiesTab } from './PropertiesTab';
import { UserAccessTab } from './UserAccessTab';

const OVERVIEW_COLUMNS = 3;

function IdentityPool({ pool }: { pool: IdentityPoolDetail }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isDeleting, setIsDeleting] = useState(false);
  const tabIds: string[] = Object.values(IDENTITY_POOL_TABS);
  const requestedTab = searchParams.get('tab') ?? '';

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={<Button onClick={() => setIsDeleting(true)}>Delete identity pool</Button>}
        >
          {pool.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Identity pool overview</Header>}>
          <KeyValuePairs
            columns={OVERVIEW_COLUMNS}
            items={[
              { label: 'Identity pool name', value: pool.name },
              {
                label: 'Identity pool ID',
                value: <CopyableValue label="Identity pool ID" value={pool.id} />,
              },
              { label: 'ARN', value: <CopyableValue label="ARN" value={pool.arn} /> },
            ]}
          />
        </Container>
        <Tabs
          ariaLabel="Identity pool"
          activeTabId={tabIds.includes(requestedTab) ? requestedTab : IDENTITY_POOL_TABS.userAccess}
          onChange={({ detail }) => setSearchParams({ tab: detail.activeTabId }, { replace: true })}
          tabs={[
            {
              id: IDENTITY_POOL_TABS.userAccess,
              label: 'User access',
              content: <UserAccessTab pool={pool} />,
            },
            {
              id: IDENTITY_POOL_TABS.identityBrowser,
              label: 'Identity browser',
              content: <IdentityBrowserTab pool={pool} />,
            },
            {
              id: IDENTITY_POOL_TABS.properties,
              label: 'Identity pool properties',
              content: <PropertiesTab pool={pool} />,
            },
          ]}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteIdentityPoolModal
          pool={pool}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(cognitoPaths.identityPools)}
        />
      )}
    </ContentLayout>
  );
}

/** Built without a capture: the tabs that the console's documentation names. */
export function IdentityPoolPage() {
  const { identityPoolId = '' } = useParams();
  return (
    <IdentityPoolContent id={identityPoolId}>
      {(pool) => <IdentityPool pool={pool} />}
    </IdentityPoolContent>
  );
}
