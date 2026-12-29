import ContentLayout from '@cloudscape-design/components/content-layout';
import Flashbar from '@cloudscape-design/components/flashbar';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { SettingsContainer } from '../settings/SettingsContainer';
import { LIST_TAB_TITLES, type ListTabId, readListTab, ssmPaths } from '../ssm-paths';
import { useAnnouncementDismissal } from './announcement-dismissal';
import { MyParametersTable } from './MyParametersTable';
import { PublicParametersTable } from './PublicParametersTable';

export function ParameterStorePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const announcement = useAnnouncementDismissal();

  return (
    <SpaceBetween size="s">
      {!announcement.isDismissed && (
        <Flashbar
          i18nStrings={{ ariaLabel: 'Announcements', infoIconAriaLabel: 'Info' }}
          items={[
            {
              id: 'validated-data-types',
              type: 'info',
              header: 'New: validated parameter data types',
              content:
                'Parameter Store can now validate values such as regions, numbers, booleans, hostnames, and URLs when you save them. Some data types require the Advanced tier.',
              dismissible: true,
              dismissLabel: 'Dismiss validated data types announcement',
              onDismiss: announcement.dismiss,
            },
          ]}
        />
      )}
      <ContentLayout header={<Header variant="h1">Parameter Store</Header>}>
        <Tabs
          ariaLabel="Parameter Store"
          activeTabId={readListTab(searchParams)}
          onChange={({ detail }) =>
            navigate(ssmPaths.listTab(detail.activeTabId as ListTabId), { replace: true })
          }
          tabs={[
            {
              id: 'my-parameters',
              label: LIST_TAB_TITLES['my-parameters'],
              content: <MyParametersTable />,
            },
            {
              id: 'public-parameters',
              label: LIST_TAB_TITLES['public-parameters'],
              content: <PublicParametersTable />,
            },
            { id: 'settings', label: LIST_TAB_TITLES.settings, content: <SettingsContainer /> },
          ]}
        />
      </ContentLayout>
    </SpaceBetween>
  );
}
