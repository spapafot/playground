import Badge from '@cloudscape-design/components/badge';
import Tabs from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { cognitoPaths } from '../cognito-paths';

export type UserPoolsTabId = 'user-pools' | 'provisioned-limits';

interface UserPoolsTabsProps {
  activeTabId: UserPoolsTabId;
  /** The active tab's content; each tab is its own route. */
  children: ReactNode;
}

/** The console's tab bar above the user pools list and the provisioned limits. */
export function UserPoolsTabs({ activeTabId, children }: UserPoolsTabsProps) {
  const navigate = useNavigate();
  const contentOf = (tabId: UserPoolsTabId) => (tabId === activeTabId ? children : null);

  return (
    <Tabs
      ariaLabel="User pools"
      activeTabId={activeTabId}
      onChange={({ detail }) => {
        if (detail.activeTabHref) navigate(detail.activeTabHref);
      }}
      tabs={[
        {
          id: 'user-pools',
          label: 'User pools',
          href: cognitoPaths.userPools,
          content: contentOf('user-pools'),
        },
        {
          id: 'provisioned-limits',
          label: (
            <>
              Provisioned limits <Badge color="blue">New</Badge>
            </>
          ),
          href: cognitoPaths.provisionedLimits,
          content: contentOf('provisioned-limits'),
        },
      ]}
    />
  );
}
