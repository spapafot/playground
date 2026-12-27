import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { findRepeatedKey, isSameJson } from '../../../utils/json';
import {
  addStatement,
  findPolicyGaps,
  isIncomplete,
  readStatements,
  removeStatement,
  type StatementDraft,
  statementLabel,
  writeStatementDraft,
} from '../policy-statement';
import { formatJsonForDisplay } from '../secret-value';
import { secretsManagerApi } from '../secretsmanager-api';
import { EditStatementPanel } from './EditStatementPanel';

/** The console's starting policy (capture 07); its empty Statement is refused until edited. */
export const POLICY_TEMPLATE = JSON.stringify({ Version: '2012-10-17', Statement: [] }, null, 2);
const EDITOR_HEIGHT_PX = 360;
// The panel sits next to the editor when there is room for both
const EDITOR_COLUMNS = [
  { colspan: { default: 12, s: 7 } },
  { colspan: { default: 12, s: 5 } },
] as const;
const DESCRIPTION = 'Add or edit a resource policy to access secrets across AWS accounts.';

interface ResourcePermissionsContainerProps {
  /** The policy kept so far (wizard) or attached (secret page); null for none. */
  policy: string | null;
  /** The stored secret the policy is for; absent in the wizard, before the secret exists. */
  secretName?: string;
  /**
   * Called with a policy that passed ValidateResourcePolicy, and the policy that it was made from.
   * A rejection shows in the editor.
   */
  onSave: (policy: string, loaded: string | null) => Promise<void> | void;
  /** Removes the policy; the secret page confirms first. Hidden without a policy. */
  onRemove: () => void;
  removeLabel?: string;
  /** Shown in place of the policy when there is none. */
  emptyText?: string;
  disabled?: boolean;
  /** Replaces the policy view, for example while the policy loads. */
  children?: React.ReactNode;
}

interface PolicyEdit {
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

interface SaveFailure {
  header: string;
  messages: string[];
}

/**
 * "Resource permissions - optional", with the inline editor of capture 07: Cancel and Save in the
 * header, the policy editor with the "Edit statement" panel, and the errors ValidateResourcePolicy
 * reports. The console's Access Analyzer counters are left out.
 */
export function ResourcePermissionsContainer({
  policy,
  secretName,
  onSave,
  onRemove,
  removeLabel = 'Remove',
  emptyText,
  disabled = false,
  children,
}: ResourcePermissionsContainerProps) {
  const [edit, setEdit] = useState<PolicyEdit | null>(null);
  const [failure, setFailure] = useState<SaveFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [showsStatementErrors, setShowsStatementErrors] = useState(false);

  function startEditing(): void {
    const text = policy ? formatJsonForDisplay(policy) : POLICY_TEMPLATE;
    setEdit({ text, openedWith: policy, hasChanged: false, selectedIndex: null, draft: null });
    setFailure(null);
    setShowsStatementErrors(false);
  }

  /** Another statement in the panel. A row that is not in the policy yet has to be finished first. */
  function showStatement(current: PolicyEdit, text: string, selectedIndex: number | null): void {
    if (current.draft && isIncomplete(current.draft)) {
      setShowsStatementErrors(true);
      return;
    }
    setShowsStatementErrors(false);
    setEdit({ ...current, text, selectedIndex, draft: null });
  }

  function refuseStatements(messages: string[]): void {
    setShowsStatementErrors(true);
    setFailure({ header: 'The resource policy is not valid', messages });
  }

  async function save(current: PolicyEdit): Promise<void> {
    const { text, openedWith, hasChanged, selectedIndex, draft } = current;
    // Before anything else: the text doesn't have these rows, so it can look unchanged
    if (draft && selectedIndex !== null && isIncomplete(draft)) {
      const label = statementLabel(readStatements(text)?.[selectedIndex], selectedIndex);
      refuseStatements([`${label}: complete or remove the rows with an error.`]);
      return;
    }
    // The alert shows the policy that is stored now, so a second save may replace it
    const loaded = hasChanged ? policy : openedWith;
    if (loaded !== null && isSameJson(text, loaded)) {
      setEdit(null);
      return;
    }
    const gaps = findPolicyGaps(text);
    if (gaps.length > 0) {
      refuseStatements(gaps);
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      const validation = await secretsManagerApi.validatePolicy(text, secretName);
      if (!validation.valid) {
        setFailure({
          header: 'The resource policy is not valid',
          messages: validation.errors.map((error) => error.message),
        });
        return;
      }
      await onSave(text, loaded);
      setEdit(null);
    } catch (error) {
      if (isChangedSinceOpened(error)) {
        setEdit((current) => current && { ...current, hasChanged: true });
        return;
      }
      setFailure({
        header: 'Failed to save the resource policy',
        messages: [error instanceof Error ? error.message : String(error)],
      });
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <Header
      variant="h2"
      info={<InfoLink topic="Resource permissions" />}
      description={edit ? undefined : DESCRIPTION}
      actions={
        edit ? (
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setEdit(null)} disabled={saving}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" onClick={() => void save(edit)} loading={saving}>
                Save
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        ) : (
          <SpaceBetween direction="horizontal" size="xs">
            {policy && (
              <Button onClick={onRemove} disabled={disabled}>
                {removeLabel}
              </Button>
            )}
            <Button onClick={startEditing} disabled={disabled}>
              Edit permissions
            </Button>
          </SpaceBetween>
        )
      }
    >
      Resource permissions - <i>optional</i>
    </Header>
  );

  if (edit) {
    const statements = readStatements(edit.text);
    const canAddStatement = statements !== null && findRepeatedKey(edit.text) === null;
    return (
      <Container header={header}>
        <SpaceBetween size="s">
          <Box variant="p">{DESCRIPTION}</Box>
          {edit.hasChanged && (
            <ChangedPolicyAlert policyName="resource policy" storedPolicy={policy} />
          )}
          <Grid gridDefinition={EDITOR_COLUMNS}>
            <SpaceBetween size="s">
              <JsonEditor
                value={edit.text}
                onChange={(text) => {
                  // The editor also reports the text that the form wrote
                  if (text !== edit.text) setEdit({ ...edit, text, draft: null });
                }}
                ariaLabel="Resource policy"
                height={EDITOR_HEIGHT_PX}
                validate
              />
              <Button
                iconName="add-plus"
                disabled={!canAddStatement}
                onClick={() =>
                  showStatement(edit, addStatement(edit.text), statements?.length ?? 0)
                }
              >
                Add new statement
              </Button>
            </SpaceBetween>
            <EditStatementPanel
              policyText={edit.text}
              selectedIndex={edit.selectedIndex}
              draft={edit.draft}
              showErrors={showsStatementErrors}
              onSelect={(index) => showStatement(edit, edit.text, index)}
              onRemove={(index) =>
                setEdit({
                  ...edit,
                  text: removeStatement(edit.text, index),
                  selectedIndex: null,
                  draft: null,
                })
              }
              onChange={(draft, index) =>
                setEdit({ ...edit, text: writeStatementDraft(edit.text, index, draft), draft })
              }
            />
          </Grid>
          {failure && (
            <Alert type="error" header={failure.header}>
              <ul>
                {failure.messages.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </Alert>
          )}
        </SpaceBetween>
      </Container>
    );
  }

  return (
    <Container header={header}>
      {children ??
        (policy ? (
          <JsonBlock text={formatJsonForDisplay(policy)} label="Resource policy" showCopyButton />
        ) : (
          emptyText && <Box color="text-body-secondary">{emptyText}</Box>
        ))}
    </Container>
  );
}
