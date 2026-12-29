import { useState } from 'react';

import { isSameValue } from '../../../utils/changed-fields';
import type { NewRule, RuleJson } from '../waf-types';
import { findReservedMetricNameError } from '../waf-fields';
import {
  findNewAddressesError,
  type NewAddresses,
  NO_ADDRESSES,
  toNewRule,
  usesNewIpSet,
} from './new-addresses';
import {
  buildRule,
  findRuleErrors,
  hasRuleErrors,
  type RuleDraft,
  type RuleErrors,
  toRuleDraft,
} from './rule-draft';
import { parseRuleText, toRuleText } from './rule-json-text';

/** What the form starts with: an empty rule of the chosen type, or the stored rule. */
export type RuleStart = { draft: RuleDraft; stored: null } | { stored: RuleJson };

export type EditorMode = 'visual' | 'json';

interface EditorState {
  /** Null while the rule is edited as JSON. */
  draft: RuleDraft | null;
  text: string;
  /** The rule that the draft came from, for the members without a field. */
  base: RuleJson | null;
}

function toEditorState(start: RuleStart): EditorState {
  if (start.stored === null) return { draft: start.draft, text: '', base: null };
  return {
    draft: toRuleDraft(start.stored),
    text: toRuleText(start.stored),
    base: start.stored,
  };
}

interface RuleContent {
  /** The rule as it is typed. Null when the JSON can't be read. */
  built: RuleJson | null;
  isComplete: boolean;
  errors: { rule?: RuleErrors; text?: string };
}

/** `opened` is the stored rule in the form of the visual editor. */
function toContent(
  { draft, text, base }: EditorState,
  isNew: boolean,
  opened?: RuleDraft,
): RuleContent {
  if (!draft) {
    const { rule, error } = parseRuleText(text);
    return { built: rule, isComplete: rule !== null, errors: { text: error } };
  }
  const built = buildRule(draft, { base, isNew });
  const errors = findRuleErrors(draft, opened);
  // The metric of a new rule gets the name of the rule
  if (isNew) errors.name ??= findReservedMetricNameError(built.Name);
  return {
    built,
    isComplete: !hasRuleErrors(errors),
    errors: { rule: errors },
  };
}

interface RuleForm {
  mode: EditorMode;
  draft: RuleDraft | null;
  text: string;
  addresses: NewAddresses;
  /** The rule creates an IP set from `addresses`. */
  needsAddresses: boolean;
  /** Why the visual editor can't be opened. Undefined when it can. */
  visualProblem: string | undefined;
  changeDraft: (changes: Partial<RuleDraft>) => void;
  changeText: (text: string) => void;
  changeAddresses: (addresses: NewAddresses) => void;
  /** Takes the content along. */
  changeMode: (mode: EditorMode) => void;
  /** Null while something is missing or wrong. */
  newRule: NewRule | null;
  errors: RuleContent['errors'] & { addresses?: string };
  isChanged: boolean;
}

/** The content of the rule form in both of its editors. */
export function useRuleForm(start: RuleStart): RuleForm {
  const isNew = start.stored === null;
  const [initial] = useState(() => toEditorState(start));
  const [state, setState] = useState(initial);
  const [addresses, setAddresses] = useState<NewAddresses>(NO_ADDRESSES);

  const { draft, text } = state;
  const openedDraft = isNew ? undefined : (initial.draft ?? undefined);
  const { built, isComplete, errors } = toContent(state, isNew, openedDraft);
  const needsAddresses = isNew && built !== null && usesNewIpSet(built);
  const addressesError = needsAddresses ? findNewAddressesError(addresses) : undefined;
  const parsedDraft = !draft && built ? toRuleDraft(built) : null;

  function findVisualProblem(): string | undefined {
    if (draft || parsedDraft) return undefined;
    return built
      ? 'The visual editor has no fields for a part of this rule.'
      : 'The JSON has an error.';
  }

  function changeMode(mode: EditorMode): void {
    if (mode === 'json' && draft && built) {
      setState({ draft: null, text: toRuleText(built), base: built });
    }
    if (mode === 'visual' && parsedDraft) setState({ draft: parsedDraft, text, base: built });
  }

  return {
    mode: draft ? 'visual' : 'json',
    draft,
    text,
    addresses,
    needsAddresses,
    visualProblem: findVisualProblem(),
    changeDraft: (changes) =>
      setState((current) => ({
        ...current,
        draft: current.draft && { ...current.draft, ...changes },
      })),
    changeText: (changed) => setState((current) => ({ ...current, text: changed })),
    changeAddresses: setAddresses,
    changeMode,
    newRule:
      built && isComplete && !addressesError
        ? toNewRule(built, needsAddresses ? addresses : null)
        : null,
    errors: { ...errors, addresses: addressesError },
    isChanged: addresses.text !== '' || !isSameValue(built, toContent(initial, isNew).built),
  };
}
