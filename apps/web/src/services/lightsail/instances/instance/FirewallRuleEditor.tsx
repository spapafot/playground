import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { instancesQueryKeys, usePutPorts } from '../instances-queries';
import type { FirewallRule } from '../instances-types';
import {
  applicationOf,
  type FirewallFamily,
  type FirewallRow,
  formatPorts,
  formatSources,
  hasSamePorts,
  type KeyedFirewallRow,
  keyedRowsFor,
  replaceRows,
} from './firewall-rules';
import { FirewallRuleModal } from './FirewallRuleModal';

interface FirewallRuleEditorProps {
  instanceName: string;
  family: FirewallFamily;
  /** The row to edit, or null to add one. */
  row: KeyedFirewallRow | null;
  /** The rules that the dialog was opened with. */
  rules: readonly FirewallRule[];
  failureHeader: string;
  onDismiss: () => void;
}

/** The dialog of one rule with its save, which sends every rule. */
export function FirewallRuleEditor({
  instanceName,
  family,
  row: openedRow,
  rules: openedRules,
  failureHeader,
  onDismiss,
}: FirewallRuleEditorProps) {
  const putPorts = usePutPorts();
  const { notify } = useNotifications();
  const {
    state: rules,
    hasChanged,
    reloadAfter,
  } = useLoadedState(instancesQueryKeys.ports(instanceName), openedRules);
  const [storedRow, setStoredRow] = useState(openedRow);
  const familyLabel = family === 'ipv4' ? 'IPv4' : 'IPv6';

  function save(row: FirewallRow): void {
    const rows = keyedRowsFor(rules, family);
    const loaded = replaceRows(rules, family, rows);
    const ports = replaceRows(
      rules,
      family,
      storedRow
        ? rows.map((existing) => (existing.key === storedRow.key ? row : existing))
        : [...rows, row],
    );
    if (isSameValue(ports, loaded)) {
      onDismiss();
      return;
    }
    putPorts.mutate(
      { name: instanceName, ports, loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Saved the ${familyLabel} firewall of ${instanceName}.`,
          });
          onDismiss();
        },
        onError: (error) => {
          reloadAfter(error, (newRules) => {
            const newRows = keyedRowsFor(newRules, family);
            setStoredRow(
              openedRow && (newRows.find((newRow) => hasSamePorts(newRow, openedRow)) ?? null),
            );
          });
        },
      },
    );
  }

  function describeNextSave(): string {
    if (storedRow) {
      return `Saving again replaces the stored rule: ${applicationOf(storedRow).label} ${formatPorts(storedRow)}, open to ${formatSources(storedRow, family)}.`;
    }
    return openedRow
      ? 'The rule was deleted. Saving again adds it as you see it here.'
      : 'Saving again adds your rule to those that are stored now.';
  }

  return (
    <FirewallRuleModal
      family={family}
      // The dialog does not show the aliases, so they stay as they are stored
      row={openedRow && storedRow ? { ...openedRow, aliases: storedRow.aliases } : openedRow}
      isSaving={putPorts.isPending}
      error={saveFailure(putPorts.error, failureHeader)}
      changedAlert={
        hasChanged && (
          <ChangedElsewhereAlert setting="The rule">{describeNextSave()}</ChangedElsewhereAlert>
        )
      }
      onDismiss={onDismiss}
      onSave={save}
    />
  );
}
