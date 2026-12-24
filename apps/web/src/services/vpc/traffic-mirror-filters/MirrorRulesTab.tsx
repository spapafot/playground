import Box from '@cloudscape-design/components/box';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { ResourceQuery } from '../../../components/ResourceTable';
import { formatValue } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { changedValues, orUnchanged, type Unchanged } from '../components/changed-values';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import {
  filtersApi,
  type MirrorDirection,
  type MirrorRule,
  type MirrorRuleSettings,
} from './filters-api';
import { useTrafficMirrorFilterChange } from './filters-queries';
import {
  formatMirrorProtocol,
  formatPorts,
  type MirrorRuleDraft,
  newRuleDraft,
  toRuleDraft,
  toRuleSettings,
} from './mirror-rules';
import { MirrorRuleFields } from './MirrorRuleFields';

const FIELD_COLUMNS = 2;

const COLUMNS: TableProps.ColumnDefinition<MirrorRule>[] = [
  {
    id: 'number',
    header: 'Number',
    cell: ({ ruleNumber }) => ruleNumber,
    sortingField: 'ruleNumber',
    isRowHeader: true,
  },
  {
    id: 'ruleAction',
    header: 'Rule action',
    cell: ({ ruleAction }) => formatValue(ruleAction),
    sortingField: 'ruleAction',
  },
  {
    id: 'protocol',
    header: 'Protocol',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ protocol }) => formatMirrorProtocol(protocol),
  },
  {
    id: 'sourcePorts',
    header: 'Source port range',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ sourcePortRange }) => formatPorts(sourcePortRange),
  },
  {
    id: 'destinationPorts',
    header: 'Destination port range',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ destinationPortRange }) => formatPorts(destinationPortRange),
  },
  {
    id: 'sourceCidr',
    header: 'Source CIDR block',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ sourceCidrBlock }) => formatValue(sourceCidrBlock),
  },
  {
    id: 'destinationCidr',
    header: 'Destination CIDR block',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ destinationCidrBlock }) => formatValue(destinationCidrBlock),
  },
  {
    id: 'description',
    header: 'Description',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ description }) => formatValue(description),
  },
];

interface RuleDialogProps<Input> {
  title: string;
  confirmLabel: string;
  initialDraft: MirrorRuleDraft;
  takenNumbers: readonly number[];
  /** What to save for a rule that is valid. */
  toInput: (rule: MirrorRuleSettings) => Input | Unchanged;
  save: (input: Input) => Promise<unknown>;
  /** "added" or "modified". */
  done: string;
  onDismiss: () => void;
}

function RuleDialog<Input>({
  title,
  confirmLabel,
  initialDraft,
  takenNumbers,
  toInput,
  save,
  done,
  onDismiss,
}: RuleDialogProps<Input>) {
  const [draft, setDraft] = useState(initialDraft);
  return (
    <ActionDialog
      title={title}
      confirmLabel={confirmLabel}
      action={useTrafficMirrorFilterChange(save)}
      toInput={() => {
        const rule = toRuleSettings(draft, takenNumbers);
        return rule && toInput(rule);
      }}
      successText={`Rule ${draft.ruleNumber} was ${done}.`}
      failureHeader={`Rule ${draft.ruleNumber} was not ${done}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <MirrorRuleFields
          draft={draft}
          takenNumbers={takenNumbers}
          columns={FIELD_COLUMNS}
          showErrors={showErrors}
          onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
        />
      )}
    </ActionDialog>
  );
}

interface OneRuleDialogProps {
  filterId: string;
  rule: MirrorRule;
  onDismiss: () => void;
}

function ModifyRuleDialog({
  filterId,
  rule,
  takenNumbers,
  onDismiss,
}: OneRuleDialogProps & { takenNumbers: readonly number[] }) {
  const [opened] = useState(() => toRuleDraft(rule));
  const openedSettings = toRuleSettings(opened, []) ?? {};
  return (
    <RuleDialog
      title="Modify rule"
      confirmLabel="Save changes"
      initialDraft={opened}
      takenNumbers={takenNumbers}
      toInput={(settings) => orUnchanged(changedValues(openedSettings, settings))}
      save={(changes) => filtersApi.updateRule(filterId, rule.ruleId, changes)}
      done="modified"
      onDismiss={onDismiss}
    />
  );
}

function DeleteRuleDialog({ filterId, rule, onDismiss }: OneRuleDialogProps) {
  return (
    <ActionDialog
      title="Delete rule"
      confirmLabel="Delete rule"
      action={useTrafficMirrorFilterChange((ruleId: string) =>
        filtersApi.deleteRule(filterId, ruleId),
      )}
      toInput={() => rule.ruleId}
      successText={`Rule ${rule.ruleNumber} was deleted.`}
      failureHeader={`Failed to delete rule ${rule.ruleNumber}`}
      onDismiss={onDismiss}
    >
      <Box>Delete rule {rule.ruleNumber}?</Box>
    </ActionDialog>
  );
}

interface MirrorRulesTabProps {
  filterId: string;
  direction: MirrorDirection;
  query: ResourceQuery<MirrorRule>;
}

/** The "Inbound rules" or "Outbound rules" tab. */
export function MirrorRulesTab({ filterId, direction, query }: MirrorRulesTabProps) {
  const isInbound = direction === 'ingress';
  const addLabel = isInbound ? 'Add inbound rule' : 'Add outbound rule';
  const numbersWithout = (ruleId?: string) =>
    (query.data ?? []).flatMap((rule) => (rule.ruleId === ruleId ? [] : (rule.ruleNumber ?? [])));
  return (
    <EntriesTable
      title={isInbound ? 'Inbound rules' : 'Outbound rules'}
      query={query}
      columns={COLUMNS}
      getKey={(rule) => rule.ruleId}
      getName={(rule) => `rule ${rule.ruleNumber}`}
      getTexts={(rule) => [
        String(rule.ruleNumber),
        rule.ruleAction,
        formatMirrorProtocol(rule.protocol),
        rule.sourceCidrBlock,
        rule.destinationCidrBlock,
        rule.description,
      ]}
      emptyDescription={`Without a rule, no ${isInbound ? 'inbound' : 'outbound'} traffic is mirrored.`}
      creation={{
        label: addLabel,
        renderDialog: (close) => (
          <RuleDialog
            title={addLabel}
            confirmLabel={addLabel}
            initialDraft={newRuleDraft(numbersWithout())}
            takenNumbers={numbersWithout()}
            toInput={(rule) => rule}
            save={(rule) => filtersApi.addRule(filterId, direction, rule)}
            done="added"
            onDismiss={close}
          />
        ),
      }}
      actions={[
        {
          id: 'modify',
          text: 'Modify rule',
          renderDialog: (rule, close) => (
            <ModifyRuleDialog
              filterId={filterId}
              rule={rule}
              takenNumbers={numbersWithout(rule.ruleId)}
              onDismiss={close}
            />
          ),
        },
        {
          id: 'delete',
          text: 'Delete rule',
          renderDialog: (rule, close) => (
            <DeleteRuleDialog filterId={filterId} rule={rule} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
