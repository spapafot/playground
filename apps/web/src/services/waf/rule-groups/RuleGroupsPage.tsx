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
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { PanelTable } from '../components/PanelTable';
import { usePanels } from '../panels/use-panels';
import { SCOPE_LABELS } from '../waf-labels';
import { RULE_GROUP_PANELS, wafKeyText, wafPaths } from '../waf-paths';
import { useRuleGroups } from '../waf-queries';
import type { RuleGroupRow, WafKey } from '../waf-types';
import { DeleteRuleGroupDialog } from './DeleteRuleGroupDialog';
import { CREATE_RULE_GROUP_PANEL, ruleGroupPanel } from './rule-group-panels';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<RuleGroupRow>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (group) => <RouterLink href={wafPaths.ruleGroup(group)}>{group.name}</RouterLink>,
    sortingComparator: (first, second) => first.name.localeCompare(second.name),
    isRowHeader: true,
    width: 240,
  },
  {
    id: 'rules',
    header: 'Rules',
    cell: (group) => (
      <RouterLink href={wafPaths.ruleGroup(group, 'rules')}>
        {`${group.ruleCount} ${group.ruleCount === 1 ? 'rule' : 'rules'}`}
      </RouterLink>
    ),
    sortingField: 'ruleCount',
    width: 100,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
    sortingField: 'description',
    width: 240,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: ({ arn }) => <CopyableValue label="ARN" value={arn} />,
    sortingField: 'arn',
    width: 320,
  },
  {
    id: 'scope',
    header: 'Scope',
    cell: ({ scope }) => SCOPE_LABELS[scope],
    sortingField: 'scope',
    width: 170,
  },
  {
    id: 'id',
    header: 'Id',
    cell: ({ id }) => <CopyableValue label="Id" value={id} />,
    sortingField: 'id',
    width: 320,
  },
];

const ACTIONS: ButtonDropdownProps.Items = [
  { id: 'details', text: 'Manage details' },
  { id: 'rules', text: 'Manage rules' },
  { id: 'response-bodies', text: 'Manage custom response bodies' },
  { id: 'delete', text: 'Delete rule group' },
];

/** The list of rule groups. All work on one of them is in a panel next to it. */
export function RuleGroupsPage() {
  const navigate = useNavigate();
  const query = useRuleGroups();
  const { address, open, discard, leaveDialog } = usePanels(
    RULE_GROUP_PANELS,
    ruleGroupPanel,
    CREATE_RULE_GROUP_PANEL,
  );
  const [deletedKey, setDeletedKey] = useState<WafKey | null>(null);
  const openKey = address && wafKeyText(address.key);
  const selected = query.data?.find((group) => wafKeyText(group) === openKey);

  function chooseAction(actionId: string): void {
    if (!selected) return;
    if (actionId === 'delete') setDeletedKey(selected);
    else open({ key: selected, panel: actionId });
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="A rule group is a collection of rules that can be reused across protection packs (web ACLs)."
      >
        Manage rule groups
      </Header>
      <PanelTable
        title="Rule groups"
        resourceLabel="rule groups"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        filteringPlaceholder="Search rule groups"
        selected={selected}
        onSelect={(group) => open({ key: group })}
        emptyAction={
          <Button onClick={() => navigate(wafPaths.createRuleGroup)}>Create rule group</Button>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              items={ACTIONS}
              disabled={!selected}
              onItemClick={({ detail }) => chooseAction(detail.id)}
            >
              Actions
            </ButtonDropdown>
            <Button variant="primary" onClick={() => navigate(wafPaths.createRuleGroup)}>
              Create rule group
            </Button>
          </SpaceBetween>
        }
      />
      {leaveDialog}
      {deletedKey && (
        <DeleteRuleGroupDialog
          ruleGroup={deletedKey}
          onDismiss={() => setDeletedKey(null)}
          onDeleted={discard}
        />
      )}
    </SpaceBetween>
  );
}
