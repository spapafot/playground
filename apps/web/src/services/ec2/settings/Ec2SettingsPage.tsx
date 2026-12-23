import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { CreditSpecificationTab, SerialConsoleTab, ZonesTab } from './AccountSettingsTabs';
import { AllowedImagesTab } from './AllowedImagesTab';
import { DataProtectionTab } from './DataProtectionTab';
import { ManagedResourcesTab } from './ManagedResourcesTab';
import {
  isSettingsTab,
  SETTINGS_TAB_SEARCH_PARAM,
  SETTINGS_TABS,
  type SettingsTab,
} from './settings-paths';

/**
 * EC2 Settings: the captured Data protection and security tab, plus the tabs whose data the
 * emulator keeps. Auto Scaling groups and EC2 console preferences are left out (docs/screens/ec2-ebs-images.md). `?tab=` opens one tab, so the
 * Dashboard can link to it.
 */
export function Ec2SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(SETTINGS_TAB_SEARCH_PARAM);
  const activeTabId: SettingsTab = isSettingsTab(requestedTab) ? requestedTab : SETTINGS_TABS[0];

  return (
    <ContentLayout header={<Header variant="h1">Settings</Header>}>
      <Tabs
        ariaLabel="Settings"
        activeTabId={activeTabId}
        // Replace, so switching tabs does not fill the browser history
        onChange={({ detail }) =>
          setSearchParams({ [SETTINGS_TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
        }
        tabs={[
          {
            id: 'data-protection',
            label: 'Data protection and security',
            content: <DataProtectionTab />,
          },
          { id: 'allowed-images', label: 'Allowed AMIs', content: <AllowedImagesTab /> },
          {
            id: 'managed-resources',
            label: 'Managed resources',
            content: <ManagedResourcesTab />,
          },
          { id: 'zones', label: 'Zones', content: <ZonesTab /> },
          {
            id: 'credit-specification',
            label: 'Default credit specification',
            content: <CreditSpecificationTab />,
          },
          { id: 'serial-console', label: 'EC2 Serial Console', content: <SerialConsoleTab /> },
        ]}
      />
    </ContentLayout>
  );
}
