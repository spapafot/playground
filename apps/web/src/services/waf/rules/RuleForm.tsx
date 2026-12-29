import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications } from '../../../shell/notifications';
import { DeleteDialog } from '../components/DeleteDialog';
import { PanelFormActions } from '../components/PanelFormActions';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { wafApi } from '../waf-api';
import { useWafSave, wafKeys } from '../waf-queries';
import type { NewRule, RuleGroupDetail, RuleJson } from '../waf-types';
import { toRuleText } from './rule-json-text';
import { RuleCapacity } from './RuleCapacity';
import { RuleContentFields, type ShortForm } from './RuleContentFields';
import { NewAddressesFields } from './SimpleRuleFields';
import { type EditorMode, type RuleStart, useRuleForm } from './use-rule-form';

const RULES_PANEL = 'rules';
const JSON_EDITOR_HEIGHT_PX = 480;

/**
 * Somebody may have moved the rule since the form was opened. It goes back only when the user typed
 * another priority into the JSON.
 */
function inCurrentPlace(rule: RuleJson, opened: RuleJson, stored: RuleJson): RuleJson {
  return rule.Priority === opened.Priority ? { ...rule, Priority: stored.Priority } : rule;
}

interface RuleFormProps {
  holder: RuleHolderRef;
  openedWith: RuleGroupDetail;
  start: RuleStart;
  shortForm?: ShortForm;
}

/** A new rule, or one that is there, as fields or as JSON. */
export function RuleForm({ holder, openedWith, start, shortForm }: RuleFormProps) {
  const { kind, key } = holder;
  const { notify } = useNotifications();
  const { open, finish } = usePanelNavigation();
  const { state, hasChanged, reloadAfter } = useLoadedState(wafKeys.detail(kind, key), openedWith);
  const form = useRuleForm(start);
  const { mode, draft, errors, newRule, addresses, needsAddresses } = form;
  const [showErrors, setShowErrors] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  useUnsavedInput(form.isChanged);

  const opened = start.stored;
  const originalName = opened?.Name;
  const stored =
    originalName === undefined
      ? undefined
      : state.document.Rules?.find((rule) => rule.Name === originalName);
  const save = useWafSave(({ rule, newIpSet }: NewRule) => {
    if (opened && stored) {
      const edited = inCurrentPlace(rule, opened, stored);
      return wafApi.replaceRule(kind, key, { rule: edited, loaded: stored });
    }
    // A rule that somebody deleted meanwhile has lost its place in the order
    const place = originalName === undefined ? {} : { Priority: undefined };
    return wafApi.addRule(kind, key, { rule: { ...rule, ...place }, newIpSet });
  });
  const deletion = useWafSave((name: string) => wafApi.deleteRule(kind, key, name));
  const addressesError = showErrors ? errors.addresses : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (!newRule) return;
    save.mutate(newRule, {
      onSuccess: () => {
        notify({ type: 'success', content: `Rule ${newRule.rule.Name} was saved.` });
        finish(RULES_PANEL);
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <>
      <form onSubmit={submit}>
        <PanelBody
          error={saveFailure(save.error, 'Failed to save the rule')}
          footer={
            <PanelFormActions
              submitLabel={originalName === undefined ? 'Add rule' : 'Save rule'}
              isSubmitting={save.isPending}
              onCancel={() => open(RULES_PANEL)}
              onDelete={
                originalName === undefined ? undefined : () => setDeletingName(originalName)
              }
            />
          }
        >
          <SegmentedControl
            label="Rule editor"
            selectedId={mode}
            options={[
              {
                id: 'visual',
                text: 'Visual',
                disabled: form.visualProblem !== undefined,
                disabledReason: form.visualProblem,
              },
              { id: 'json', text: 'JSON' },
            ]}
            onChange={({ detail }) => form.changeMode(detail.selectedId as EditorMode)}
          />
          {draft ? (
            <RuleContentFields
              draft={draft}
              errors={showErrors ? errors.rule : undefined}
              scope={key.scope}
              shortForm={shortForm}
              responseBodies={state.document.CustomResponseBodies ?? {}}
              addresses={addresses}
              needsAddresses={needsAddresses}
              addressesError={addressesError}
              onAddressesChange={form.changeAddresses}
              onChange={form.changeDraft}
            />
          ) : (
            <SpaceBetween size="m">
              {form.visualProblem && !errors.text && (
                <Alert type="info">
                  {form.visualProblem} Edit it as JSON. A save keeps everything that you don&apos;t
                  change here.
                </Alert>
              )}
              <JsonEditor
                ariaLabel="Rule JSON"
                value={form.text}
                height={JSON_EDITOR_HEIGHT_PX}
                errorText={errors.text}
                onChange={form.changeText}
              />
              {needsAddresses && (
                <Container>
                  <NewAddressesFields
                    addresses={addresses}
                    error={addressesError}
                    ruleName={newRule?.rule.Name ?? ''}
                    onChange={form.changeAddresses}
                  />
                </Container>
              )}
            </SpaceBetween>
          )}
          <RuleCapacity
            holder={holder}
            detail={state}
            newRule={newRule}
            replacedName={stored?.Name}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting={`Rule ${originalName ?? ''}`}>
              {stored
                ? 'Saving again replaces the rule that is stored now:'
                : 'It was deleted. Saving again adds it after all other rules.'}
              {stored && <JsonBlock text={toRuleText(stored)} label="stored rule" />}
            </ChangedElsewhereAlert>
          )}
        </PanelBody>
      </form>
      {deletingName !== null && (
        <DeleteDialog
          resourceType="rule"
          name={deletingName}
          deletion={deletion}
          variables={deletingName}
          onDismiss={() => setDeletingName(null)}
          onDeleted={() => finish(RULES_PANEL)}
        />
      )}
    </>
  );
}
