import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { readTab } from '../../components/tab-param';
import { HowItWorks } from '../components/HowItWorks';
import { BROWSER_TAB_IDS, type BrowserTabId, toolsPaths } from '../tools-paths';
import { BrowsersTable } from './BrowsersTable';
import { ProfilesTable } from './ProfilesTable';

/**
 * The console's Browser page with its Browsers and Profiles tabs; the tab is kept in ?tab=.
 * The third "How it works" step (sessions and observability) is left out: neither is supported.
 */
export function BrowserPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = readTab(searchParams, BROWSER_TAB_IDS);

  return (
    <ContentLayout header={<Header variant="h1">Browser</Header>}>
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Use built-in or custom',
              description:
                'Augment your agent to securely interact with web applications, fill forms, navigate websites, and extract information in a fully managed environment.',
              action: (
                <Button onClick={() => navigate(toolsPaths.createBrowser)}>Create browser</Button>
              ),
            },
            {
              title: 'Integrate and invoke',
              description:
                'Use any foundation model or popular browser automation frameworks including Playwright, and Browser Use to orchestrate actions in the browser. Create profiles to store data across browser sessions.',
              action: (
                <Button onClick={() => navigate(toolsPaths.createProfile)}>Create profile</Button>
              ),
            },
          ]}
        />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(toolsPaths.browser(detail.activeTabId as BrowserTabId), { replace: true })
          }
          tabs={[
            { id: 'browsers', label: 'Browsers', content: <BrowsersTable /> },
            { id: 'profiles', label: 'Profiles', content: <ProfilesTable /> },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
