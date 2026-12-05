import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate } from 'react-router-dom';

import { IamTagsTab } from '../components/IamTagsTab';
import { PermissionsPoliciesTable } from '../components/PermissionsPoliciesTable';
import { PolicyDocumentView } from '../components/PolicyDocumentView';
import { useTabParam } from '../components/use-tab-param';
import { iamPaths } from '../iam-paths';
import { useSetRoleTags } from '../iam-queries';
import type { RoleDetail } from '../iam-types';

const ROLE_TAB_IDS = ['permissions', 'trust-relationships', 'tags'];

interface RoleTabProps {
  role: RoleDetail;
}

function TrustRelationshipsTab({ role }: RoleTabProps) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Entities that can assume this role under specified conditions."
          actions={
            <Button onClick={() => navigate(iamPaths.editTrustPolicy(role.roleName))}>
              Edit trust policy
            </Button>
          }
        >
          Trusted entities
        </Header>
      }
    >
      <PolicyDocumentView document={role.trustPolicy} label="Trust policy" />
    </Container>
  );
}

function TagsTab({ role }: RoleTabProps) {
  const setRoleTags = useSetRoleTags(role.roleName);
  return <IamTagsTab tags={role.tags} saveTags={setRoleTags} />;
}

export function RoleTabs({ role }: RoleTabProps) {
  const [activeTabId, setActiveTabId] = useTabParam(ROLE_TAB_IDS);
  const tabs: TabsProps.Tab[] = [
    {
      id: 'permissions',
      label: 'Permissions',
      content: (
        <PermissionsPoliciesTable
          kind="role"
          name={role.roleName}
          description="You can attach up to 20 managed policies."
          thirdColumn="attachedEntities"
        />
      ),
    },
    {
      id: 'trust-relationships',
      label: 'Trust relationships',
      content: <TrustRelationshipsTab role={role} />,
    },
    {
      id: 'tags',
      label: `Tags (${Object.keys(role.tags).length})`,
      content: <TagsTab role={role} />,
    },
  ];

  return (
    <Tabs
      ariaLabel="Role settings"
      tabs={tabs}
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
    />
  );
}
