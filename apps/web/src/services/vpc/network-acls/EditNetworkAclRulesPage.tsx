import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { isSameValue } from '../components/changed-values';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { networkAclPaths } from '../vpc-paths';
import { EDIT_RULES_PAGES } from './network-acl-pages';
import {
  formatRulePorts,
  formatRuleProtocol,
  isDraftValid,
  isFinalRule,
  NETWORK_ACL_RULE_TYPES,
  type NetworkAclRuleDraft,
  newDraft,
  ruleTypeById,
  toDrafts,
  toRule,
  validateDraft,
} from './network-acl-rules';
import type { NetworkAclRuleDirection, NetworkAclSummary } from './network-acls-api';
import { useNetworkAcl, useSaveNetworkAclRules } from './network-acls-queries';

/** AWS raises the quota of 20 rules in one direction up to 40. */
const MAX_RULES = 40;
const TYPE_OPTIONS: SelectProps.Option[] = NETWORK_ACL_RULE_TYPES.map(({ id, label }) => ({
  value: id,
  label,
}));
const ACTION_OPTIONS = [
  { value: 'allow', label: 'Allow' },
  { value: 'deny', label: 'Deny' },
] as const;

/** One row per rule on wide screens, three fields per row on narrow ones. */
const RULE_GRID: AttributeEditorProps.GridLayout[] = [
  { breakpoint: 'l', rows: [[2, 4, 3, 3, 4, 2]], removeButton: { width: 'auto' } },
  {
    rows: [
      [1, 1],
      [1, 1],
      [1, 1],
    ],
  },
];

/** The text of a protocol or port field that the rule's type fixes. */
function fixedProtocol(draft: NetworkAclRuleDraft): string | null {
  const { protocol } = ruleTypeById(draft.typeId);
  return protocol === null ? null : formatRuleProtocol(protocol);
}

function fixedPorts(draft: NetworkAclRuleDraft): string | null {
  const { ports } = ruleTypeById(draft.typeId);
  if (ports === 'range' || ports === 'icmp') return null;
  if (ports === 'none') return 'All';
  return formatRulePorts({ ...toRule(draft), icmp: null });
}

function compareRuleNumbers(left: NetworkAclRuleDraft, right: NetworkAclRuleDraft): number {
  return (Number(left.ruleNumber) || Infinity) - (Number(right.ruleNumber) || Infinity);
}

interface RulesFormProps {
  networkAcl: NetworkAclSummary;
  direction: NetworkAclRuleDirection;
}

function RulesForm({ networkAcl, direction }: RulesFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-edit-network-acl-${direction}`);
  const save = useSaveNetworkAclRules(networkAcl.networkAclId, direction);
  // What the page showed when it opened: a reload in the background can bring other rules
  const [previousRules] = useState(() =>
    (direction === 'inbound' ? networkAcl.inboundRules : networkAcl.outboundRules).filter(
      (rule) => !isFinalRule(rule),
    ),
  );
  const [openedDrafts] = useState(() => toDrafts(previousRules));
  const [drafts, setDrafts] = useState<NetworkAclRuleDraft[]>(openedDrafts);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = networkAclPaths.details(
    networkAcl.networkAclId,
    direction === 'inbound' ? undefined : EDIT_RULES_PAGES.outbound.tab,
  );
  const cidrLabel = direction === 'inbound' ? 'Source' : 'Destination';

  const errorsOf = (draft: NetworkAclRuleDraft) => validateDraft(draft, drafts);
  const shownError =
    (field: keyof ReturnType<typeof errorsOf>) =>
    (draft: NetworkAclRuleDraft): string | undefined =>
      hasSubmitted ? errorsOf(draft)[field] : undefined;

  function update(index: number, changes: Partial<NetworkAclRuleDraft>): void {
    setDrafts(
      drafts.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...changes } : draft)),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!drafts.every((draft) => isDraftValid(errorsOf(draft)))) return;
    const rules = drafts.map(toRule);
    if (isSameValue(rules, openedDrafts.map(toRule))) {
      navigate(detailsPath);
      return;
    }
    const input = { rules, previousRules };
    save.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(
          `The ${direction} rules of network ACL ${networkAcl.networkAclId} were updated.`,
        );
        navigate(detailsPath);
      },
      onError: (error) => flash.reportFailure(error, `Failed to update the ${direction} rules`),
    });
  }

  const definition: AttributeEditorProps.FieldDefinition<NetworkAclRuleDraft>[] = [
    {
      label: 'Rule number',
      errorText: shownError('ruleNumber'),
      control: (draft, index) => (
        <Input
          value={draft.ruleNumber}
          inputMode="numeric"
          ariaLabel={`Rule number of rule ${index + 1}`}
          onChange={({ detail }) => update(index, { ruleNumber: detail.value })}
        />
      ),
    },
    {
      label: 'Type',
      control: (draft, index) => (
        <Select
          options={TYPE_OPTIONS}
          filteringType="auto"
          expandToViewport
          ariaLabel={`Type of rule ${index + 1}`}
          selectedOption={TYPE_OPTIONS.find((option) => option.value === draft.typeId) ?? null}
          onChange={({ detail }) =>
            update(index, { typeId: detail.selectedOption.value, ports: '', protocol: '' })
          }
        />
      ),
    },
    {
      label: 'Protocol',
      errorText: shownError('protocol'),
      control: (draft, index) => (
        <Input
          value={fixedProtocol(draft) ?? draft.protocol}
          disabled={fixedProtocol(draft) !== null}
          placeholder="47"
          ariaLabel={`Protocol of rule ${index + 1}`}
          onChange={({ detail }) => update(index, { protocol: detail.value })}
        />
      ),
    },
    {
      label: 'Port range',
      errorText: shownError('ports'),
      control: (draft, index) => (
        <Input
          value={fixedPorts(draft) ?? draft.ports}
          disabled={fixedPorts(draft) !== null}
          placeholder={ruleTypeById(draft.typeId).ports === 'icmp' ? '8/0' : '1024-65535'}
          ariaLabel={`Port range of rule ${index + 1}`}
          onChange={({ detail }) => update(index, { ports: detail.value })}
        />
      ),
    },
    {
      label: cidrLabel,
      errorText: shownError('cidr'),
      control: (draft, index) => (
        <Input
          value={draft.cidr}
          placeholder="0.0.0.0/0"
          ariaLabel={`${cidrLabel} of rule ${index + 1}`}
          onChange={({ detail }) => update(index, { cidr: detail.value })}
        />
      ),
    },
    {
      label: 'Allow/Deny',
      control: (draft, index) => (
        <Select
          options={ACTION_OPTIONS}
          expandToViewport
          ariaLabel={`Allow or deny rule ${index + 1}`}
          selectedOption={ACTION_OPTIONS.find((option) => option.value === draft.action) ?? null}
          onChange={({ detail }) =>
            update(index, { action: detail.selectedOption.value === 'deny' ? 'deny' : 'allow' })
          }
        />
      ),
    },
  ];

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={save.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="Rules are evaluated in the order of their numbers, starting with the lowest."
              actions={
                <Button
                  formAction="none"
                  disabled={drafts.length < 2}
                  onClick={() => setDrafts([...drafts].sort(compareRuleNumbers))}
                >
                  Sort by rule number
                </Button>
              }
            >
              {direction === 'inbound' ? 'Inbound rules' : 'Outbound rules'}
            </Header>
          }
        >
          <SpaceBetween size="m">
            <AttributeEditor
              items={drafts}
              definition={definition}
              gridLayout={RULE_GRID}
              addButtonText="Add new rule"
              disableAddButton={drafts.length >= MAX_RULES}
              removeButtonText="Remove"
              removeButtonAriaLabel={(draft) => `Remove rule ${draft.ruleNumber}`}
              empty="This network ACL has no rules, so it denies all traffic."
              onAddButtonClick={() => setDrafts([...drafts, newDraft(drafts)])}
              onRemoveButtonClick={({ detail }) =>
                setDrafts(drafts.filter((_draft, index) => index !== detail.itemIndex))
              }
            />
            <Box color="text-body-secondary">
              The last rule (*) denies all traffic that no other rule matches. You cannot change it.
            </Box>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

function EditNetworkAclRulesPage({ direction }: { direction: NetworkAclRuleDirection }) {
  const { networkAclId = '' } = useParams();
  const networkAcl = useNetworkAcl(networkAclId);
  return (
    <ResourceDetailLayout
      id={networkAclId}
      heading={`${EDIT_RULES_PAGES[direction].title} (${networkAclId})`}
      resourceType="network ACL"
      query={networkAcl}
      listHref={networkAclPaths.list}
      listTitle="Network ACLs"
    >
      {(acl) => (
        <SpaceBetween size="l">
          <EmulatorLimitAlert limit="network-acl-rules" />
          <RulesForm networkAcl={acl} direction={direction} />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}

export function EditInboundRulesPage() {
  return <EditNetworkAclRulesPage direction="inbound" />;
}

export function EditOutboundRulesPage() {
  return <EditNetworkAclRulesPage direction="outbound" />;
}
