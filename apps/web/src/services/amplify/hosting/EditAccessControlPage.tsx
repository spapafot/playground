import {
  Alert,
  Button,
  CheckboxField,
  Divider,
  PasswordField,
  SelectField,
  TextField,
} from '@aws-amplify/ui-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import {
  ChangedElsewhereWarning,
  ErrorState,
  ExternalLink,
  LoadingState,
  PageHeading,
  useAmplifyToast,
} from '../ui';
import {
  accessDraft,
  accessInput,
  accessRowErrors,
  changedAccessRows,
  hasAccessErrors,
  PUBLIC_SETTING,
  reapplyAccess,
  replacedAccess,
  RESTRICTED_SETTING,
  type AccessDraftRow,
  type AccessRowErrors,
} from './access-model';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, useAppIdParam, type AppPageContentProps } from './AppPage';
import { hostingQueryKeys, useAccessControl, useUpdateAccessControl } from './hosting-queries';
import type { AccessControl } from './hosting-types';

/** Manage access (capture 16): the access setting, username and password of every branch. */
export function EditAccessControlPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'Security: Access control', href: amplifyPaths.accessControl(appId) },
        { text: 'Manage access control' },
      ]}
      content={EditAccessControl}
    />
  );
}

function EditAccessControl({ app }: AppPageContentProps) {
  const appId = app.appId;
  const accessControl = useAccessControl(appId);
  const openedWith = freshData(accessControl);
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Manage access control"
        description={
          <>
            Restrict access to your branches with a username and password.{' '}
            <ExternalLink href={AMPLIFY_DOCS.accessControl}>Learn more</ExternalLink>
          </>
        }
      />
      {!openedWith && !accessControl.isError && <LoadingState text="Loading access control" />}
      {accessControl.isError && (
        <ErrorState
          heading="Failed to load access control"
          error={accessControl.error}
          onRetry={() => void accessControl.refetch()}
        />
      )}
      {openedWith && <AccessForm appId={appId} openedWith={openedWith} />}
    </div>
  );
}

interface AccessFormProps {
  appId: string;
  openedWith: AccessControl;
}

function AccessForm({ appId, openedWith }: AccessFormProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateAccessControl(appId);
  const {
    state: stored,
    firstOpened,
    values: draft,
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(hostingQueryKeys.access(appId), openedWith, accessDraft, {
    reapply: reapplyAccess,
  });
  const [showErrors, setShowErrors] = useState(false);

  const rows = draft.allBranches ? [draft.app] : draft.branches;
  const changedRows = new Set(changedAccessRows(draft, stored));
  const rowErrors = rows.map((row) => (changedRows.has(row) ? accessRowErrors(row) : {}));
  const replaced = replacedAccess(draft, stored, firstOpened);

  function changeRow(index: number, rowChange: Partial<AccessDraftRow>): void {
    if (draft.allBranches) {
      change({ app: { ...draft.app, ...rowChange } });
      return;
    }
    change({
      branches: draft.branches.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...rowChange } : row,
      ),
    });
  }

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setShowErrors(true);
    if (rowErrors.some(hasAccessErrors)) {
      return;
    }
    const input = accessInput(draft, stored);
    if (!input) {
      void navigate(amplifyPaths.accessControl(appId));
      return;
    }
    update.mutate(input, {
      onSuccess: () => {
        toast.show({ type: 'success', message: 'Successfully updated access control.' });
        void navigate(amplifyPaths.accessControl(appId));
      },
      onError: (error) => reloadAfter(error),
    });
  }

  return (
    <form className="pg-amh-stack" onSubmit={save} noValidate>
      <CheckboxField
        label="Manage access for all branches"
        name="allBranches"
        checked={draft.allBranches}
        onChange={(event) => change({ allBranches: event.target.checked })}
      />
      {rows.map((row, index) => (
        <AccessRowFields
          key={row.branchName}
          row={row}
          errors={showErrors ? (rowErrors[index] ?? {}) : {}}
          onChange={(rowChange) => changeRow(index, rowChange)}
        />
      ))}
      {hasChanged && (
        <ChangedElsewhereWarning setting="The access control">
          The branches that you left alone now show the new settings.
          {draft.deletedBranches.length > 0 &&
            ` These branches were deleted, and what you entered for them is gone: ${draft.deletedBranches.join(', ')}.`}
          {replaced.length > 0 && ` Saving again replaces these: ${replaced.join(', ')}.`}
        </ChangedElsewhereWarning>
      )}
      {update.isError && !isChangedSinceOpened(update.error) && (
        <Alert variation="error" heading="Failed to update access control">
          {update.error.message}
        </Alert>
      )}
      <div className="pg-amh-form-footer pg-amh-form-footer--wide">
        <Divider />
        <div className="pg-amh-actions">
          <Button variation="link" onClick={() => void navigate(amplifyPaths.accessControl(appId))}>
            Cancel
          </Button>
          <DoubleClickGuard>
            <Button variation="primary" type="submit" isLoading={update.isPending}>
              Save
            </Button>
          </DoubleClickGuard>
        </div>
      </div>
    </form>
  );
}

interface AccessRowFieldsProps {
  row: AccessDraftRow;
  errors: AccessRowErrors;
  onChange: (change: Partial<AccessDraftRow>) => void;
}

function AccessRowFields({ row, errors, onChange }: AccessRowFieldsProps) {
  const keepsStored = row.restricted && row.hasCredentials;
  return (
    <div className="pg-amh-row" role="group" aria-label={row.branchName}>
      <TextField label="Branch" value={row.branchName} isDisabled />
      <SelectField
        label="Access settings"
        value={row.restricted ? RESTRICTED_SETTING : PUBLIC_SETTING}
        onChange={(event) => onChange({ restricted: event.target.value === RESTRICTED_SETTING })}
      >
        <option value={PUBLIC_SETTING}>{PUBLIC_SETTING}</option>
        <option value={RESTRICTED_SETTING}>{RESTRICTED_SETTING}</option>
      </SelectField>
      <TextField
        label="Username"
        value={row.username}
        autoComplete="off"
        placeholder={keepsStored ? 'Unchanged' : undefined}
        hasError={errors.username !== undefined}
        errorMessage={errors.username}
        onChange={(event) => onChange({ username: event.target.value })}
      />
      <PasswordField
        label="Password"
        value={row.password}
        autoComplete="new-password"
        hideShowPassword
        placeholder={keepsStored ? 'Unchanged' : undefined}
        hasError={errors.password !== undefined}
        errorMessage={errors.password}
        onChange={(event) => onChange({ password: event.target.value })}
      />
    </div>
  );
}
