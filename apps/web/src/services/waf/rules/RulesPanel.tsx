import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Icon from '@cloudscape-design/components/icon';
import List from '@cloudscape-design/components/list';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { RuleHolderState } from '../panels/RuleHolderState';
import { wafApi } from '../waf-api';
import { useRuleCapacities, useWafSave } from '../waf-queries';
import type { OrderEdit, RuleJson } from '../waf-types';
import { isInCountMode, mergeOrder, sortedRules } from './rule-order';

interface RuleListProps {
  holder: RuleHolderRef;
  rules: readonly RuleJson[];
}

function RuleList({ holder: { kind, key }, rules }: RuleListProps) {
  const { notify } = useNotifications();
  const { hrefOf, open } = usePanelNavigation();
  const { data: capacities } = useRuleCapacities(kind, key);
  const save = useWafSave((edit: OrderEdit) => wafApi.reorderRules(kind, key, edit));
  const names = rules.map((rule) => rule.Name);
  /** The order that is being edited, and the stored one that it was made from. */
  const [edit, setEdit] = useState<OrderEdit | null>(null);
  const isChanged = edit !== null && !isSameValue(edit.names, edit.loaded);
  useUnsavedInput(isChanged);

  // Somebody else can add or delete rules at any time
  const order = edit ? mergeOrder(edit.names, names) : names;
  const shownRules = order.flatMap((name) => rules.find((rule) => rule.Name === name) ?? []);
  const hasConflict = isChangedSinceOpened(save.error);

  function stopEditing(): void {
    setEdit(null);
    save.reset();
  }

  function saveOrder(): void {
    if (!edit) return;
    // After a refusal the user has seen the rules that are there now
    const loaded = hasConflict ? names : edit.loaded;
    save.mutate(
      { names: hasConflict ? order : edit.names, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'The order of the rules was saved.' });
          stopEditing();
        },
      },
    );
  }

  return (
    <PanelBody
      error={saveFailure(save.error, 'Failed to save the order of the rules')}
      footer={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => (edit ? stopEditing() : open())}>
            Cancel
          </Button>
          {edit ? (
            <DoubleClickGuard>
              <Button
                variant="primary"
                loading={save.isPending}
                disabled={!isChanged}
                onClick={saveOrder}
              >
                Save rule order
              </Button>
            </DoubleClickGuard>
          ) : (
            <Button disabled={rules.length < 2} onClick={() => setEdit({ names, loaded: names })}>
              Edit rule order
            </Button>
          )}
        </SpaceBetween>
      }
    >
      <SpaceBetween size="s">
        <Box color="text-body-secondary" fontSize="body-s">
          Rules are shown in ascending rule priority order.
        </Box>
        {rules.length === 0 ? (
          <Box color="text-status-inactive">No rules</Box>
        ) : (
          <List
            ariaLabel="Rules"
            items={shownRules}
            sortable={edit !== null}
            sortDisabled={save.isPending}
            onSortingChange={({ detail }) =>
              setEdit(edit && { ...edit, names: detail.items.map((rule) => rule.Name) })
            }
            renderItem={(rule) => {
              const capacity = capacities?.[rule.Name];
              return {
                id: rule.Name,
                announcementLabel: rule.Name,
                content: edit ? (
                  rule.Name
                ) : (
                  <RouterLink href={hrefOf('rule', rule.Name)}>{rule.Name}</RouterLink>
                ),
                secondaryContent: isInCountMode(rule) && (
                  <StatusIndicator type="pending" colorOverride="grey">
                    Running in Count mode
                  </StatusIndicator>
                ),
                actions: (
                  <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                    {typeof capacity === 'number' && (
                      <Badge color="blue">{`${capacity} WCU`}</Badge>
                    )}
                    <Icon name="angle-right" />
                  </SpaceBetween>
                ),
              };
            }}
          />
        )}
        <Button
          disabled={edit !== null}
          // A rule group can't hold other groups, so there is only one way to add a rule
          onClick={() => open(kind === 'web-acls' ? 'add-rule' : 'add-custom-rule')}
        >
          Add rule
        </Button>
      </SpaceBetween>
      {hasConflict && (
        <ChangedElsewhereAlert setting="The rules">
          Saving again puts them in the order above. Rules that were added meanwhile are at the end.
        </ChangedElsewhereAlert>
      )}
    </PanelBody>
  );
}

/** The rules of a web ACL or rule group, and their order. */
export function RulesPanel({ holder }: { holder: RuleHolderRef }) {
  return (
    <PanelBody back={{ text: holder.key.name }}>
      <RuleHolderState holder={holder}>
        {(detail) => <RuleList holder={holder} rules={sortedRules(detail)} />}
      </RuleHolderState>
    </PanelBody>
  );
}
