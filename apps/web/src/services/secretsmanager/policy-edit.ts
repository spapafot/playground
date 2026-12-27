import { isSameJson } from '../../utils/json';
import { isIncomplete, type StatementDraft } from './policy-statement';
import { formatJsonForDisplay } from './secret-value';

/** The console's starting policy (capture 07); its empty Statement is refused until edited. */
const POLICY_TEMPLATE = JSON.stringify({ Version: '2012-10-17', Statement: [] }, null, 2);

/** An open editor of a resource policy, before its own Save. */
export interface PolicyEdit {
  text: string;
  /** The policy that the editor was opened with. */
  openedWith: string | null;
  /** True once a save was refused because the policy was changed elsewhere too. */
  hasChanged: boolean;
  /** The statement in the "Edit statement" panel. */
  selectedIndex: number | null;
  /** Its form, once something was edited there. It goes away when the text itself is edited. */
  draft: StatementDraft | null;
}

export function openPolicyEdit(policy: string | null): PolicyEdit {
  return {
    text: policy ? formatJsonForDisplay(policy) : POLICY_TEMPLATE,
    openedWith: policy,
    hasChanged: false,
    selectedIndex: null,
    draft: null,
  };
}

/** Whether something would be lost when the editor is left without its Save. */
export function hasUnsavedPolicy(edit: PolicyEdit | null): boolean {
  if (edit === null) return false;
  if (edit.draft && isIncomplete(edit.draft)) return true;
  return !isSameJson(edit.text, edit.openedWith ?? POLICY_TEMPLATE);
}
