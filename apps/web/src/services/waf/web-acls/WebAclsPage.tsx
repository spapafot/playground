import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { PanelTable } from '../components/PanelTable';
import { usePanels } from '../panels/use-panels';
import { SCOPE_LABELS, WEB_ACL_LIST_TITLE } from '../waf-labels';
import { WEB_ACL_PANELS, wafKeyText, wafPaths } from '../waf-paths';
import { useWebAcls } from '../waf-queries';
import type { WafKey, WebAclRow } from '../waf-types';
import { DeleteWebAclDialog } from './DeleteWebAclDialog';
import { webAclPanel } from './web-acl-panels';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<WebAclRow>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (webAcl) => <RouterLink href={wafPaths.webAcl(webAcl)}>{webAcl.name}</RouterLink>,
    sortingComparator: (first, second) => first.name.localeCompare(second.name),
    isRowHeader: true,
    width: 200,
  },
  {
    id: 'rules',
    header: 'Rules',
    cell: (webAcl) => (
      <RouterLink href={wafPaths.webAcl(webAcl, 'rules')}>
        {`${webAcl.ruleCount} ${webAcl.ruleCount === 1 ? 'rule' : 'rules'}`}
      </RouterLink>
    ),
    sortingField: 'ruleCount',
    width: 100,
  },
  {
    id: 'resources',
    header: 'Resources',
    cell: (webAcl) => (
      <RouterLink
        href={wafPaths.webAcl(webAcl, 'resources')}
        ariaLabel={`Manage resources of ${webAcl.name}`}
      >
        Manage
      </RouterLink>
    ),
    width: 120,
  },
  {
    id: 'dashboard',
    header: 'Dashboard',
    cell: (webAcl) => (
      <RouterLink href={wafPaths.dashboard(webAcl)} ariaLabel={`View dashboard of ${webAcl.name}`}>
        View
      </RouterLink>
    ),
    width: 120,
  },
  {
    id: 'sampledRequests',
    header: 'Sampled requests',
    cell: (webAcl) => (
      <RouterLink
        href={wafPaths.sampledRequests(webAcl)}
        ariaLabel={`View sampled requests of ${webAcl.name}`}
      >
        View
      </RouterLink>
    ),
    width: 160,
  },
  {
    id: 'logging',
    header: 'Logging & metrics',
    cell: (webAcl) => (
      <RouterLink href={wafPaths.logging(webAcl)} ariaLabel={`Configure logging of ${webAcl.name}`}>
        {webAcl.isLoggingEnabled ? 'Enabled' : 'Not enabled'}
      </RouterLink>
    ),
    sortingField: 'isLoggingEnabled',
    width: 170,
  },
  {
    id: 'scope',
    header: 'Scope',
    cell: ({ scope }) => SCOPE_LABELS[scope],
    sortingField: 'scope',
    width: 170,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: ({ arn }) => <CopyableValue label="ARN" value={arn} />,
    sortingField: 'arn',
    width: 320,
  },
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <CopyableValue label="ID" value={id} />,
    sortingField: 'id',
    width: 320,
  },
];

const MANAGE_ITEMS: ButtonDropdownProps.Items = [
  {
    text: 'Manage',
    items: [
      { id: 'details', text: 'Manage details' },
      { id: 'resources', text: 'Manage resources' },
      { id: 'rules', text: 'Manage rules' },
      { id: 'logging', text: 'Manage logging configuration' },
      { id: 'response-bodies', text: 'Manage custom response bodies' },
    ],
  },
  {
    text: 'View',
    items: [
      { id: 'dashboard', text: 'View dashboard' },
      { id: 'sampled-requests', text: 'View sampled requests' },
    ],
  },
  { id: 'delete', text: 'Delete protection pack (web ACL)' },
];

/** Where an entry of the menu leads. "Delete" opens a dialog instead. */
const MENU_TARGETS = new Map<string, (key: WafKey) => string>([
  ['details', (key) => wafPaths.webAcl(key, 'details')],
  ['resources', (key) => wafPaths.webAcl(key, 'resources')],
  ['rules', (key) => wafPaths.webAcl(key, 'rules')],
  ['response-bodies', (key) => wafPaths.webAcl(key, 'response-bodies')],
  ['logging', wafPaths.logging],
  ['dashboard', wafPaths.dashboard],
  ['sampled-requests', wafPaths.sampledRequests],
]);

/** The list of web ACLs. All work on one of them is in a panel next to it. */
export function WebAclsPage() {
  const navigate = useNavigate();
  const query = useWebAcls();
  const { address, open, discard, leaveDialog } = usePanels(WEB_ACL_PANELS, webAclPanel);
  const [deletedKey, setDeletedKey] = useState<WafKey | null>(null);
  const openKey = address && wafKeyText(address.key);
  const selected = query.data?.find((webAcl) => wafKeyText(webAcl) === openKey);

  function chooseAction(actionId: string): void {
    if (!selected) return;
    const target = MENU_TARGETS.get(actionId);
    if (target) navigate(target(selected));
    else setDeletedKey(selected);
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="View your secured assets and their active security controls."
      >
        Resources and protection packs (web ACLs)
      </Header>
      <PanelTable
        title={WEB_ACL_LIST_TITLE}
        resourceLabel="protection packs (web ACLs)"
        description="Use protection packs (web ACLs) to combine rules and rule sets that protect your infrastructure from threats."
        info={<InfoLink topic="Protection packs (web ACLs)" />}
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        filteringPlaceholder="Search protection packs (web ACLs) by name, id, scope, etc."
        selected={selected}
        onSelect={(webAcl) => open({ key: webAcl })}
        emptyAction={
          <Button onClick={() => navigate(wafPaths.createWebAcl)}>
            Create protection pack (web ACL)
          </Button>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              items={MANAGE_ITEMS}
              disabled={!selected}
              onItemClick={({ detail }) => chooseAction(detail.id)}
            >
              Actions
            </ButtonDropdown>
            <Button variant="primary" onClick={() => navigate(wafPaths.createWebAcl)}>
              Create protection pack (web ACL)
            </Button>
          </SpaceBetween>
        }
      />
      {leaveDialog}
      {deletedKey && (
        <DeleteWebAclDialog
          webAcl={deletedKey}
          onDismiss={() => setDeletedKey(null)}
          onDeleted={discard}
        />
      )}
    </SpaceBetween>
  );
}
