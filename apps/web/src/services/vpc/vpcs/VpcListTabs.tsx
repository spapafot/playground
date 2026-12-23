import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { encryptionControlPaths, vpcPaths } from '../vpc-paths';

type VpcListTab = 'vpcs' | 'encryption-controls';

interface VpcListTabsProps {
  activeTab: VpcListTab;
  children: ReactNode;
}

/** Your VPCs: the list of VPCs and the list of encryption controls, each with its own path. */
export function VpcListTabs({ activeTab, children }: VpcListTabsProps) {
  const navigate = useNavigate();
  const contentOf = (tab: VpcListTab) => (tab === activeTab ? children : null);
  return (
    <ContentLayout header={<Header variant="h1">Your VPCs</Header>}>
      <Tabs
        ariaLabel="Your VPCs"
        activeTabId={activeTab}
        onChange={({ detail }) =>
          navigate(detail.activeTabId === 'vpcs' ? vpcPaths.vpcs : encryptionControlPaths.list)
        }
        tabs={[
          { id: 'vpcs', label: 'VPCs', content: contentOf('vpcs') },
          {
            id: 'encryption-controls',
            label: 'VPC encryption controls',
            content: contentOf('encryption-controls'),
          },
        ]}
      />
    </ContentLayout>
  );
}
