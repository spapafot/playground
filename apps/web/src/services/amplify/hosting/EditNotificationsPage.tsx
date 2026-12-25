import { Alert, Autocomplete, Button, Divider, TextField } from '@aws-amplify/ui-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyBranches } from '../amplify-queries';
import { ErrorState, ExternalLink, Icon, LoadingState, PageHeading, useAmplifyToast } from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, useAppIdParam, type AppPageContentProps } from './AppPage';
import { useBuildNotifications, useUpdateNotifications } from './hosting-queries';
import {
  ALL_BRANCHES_LABEL,
  type BuildNotification,
  type NotificationInput,
} from './hosting-types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DraftRow {
  key: number;
  email: string;
  /** The combobox text: "All branches" or a branch name. */
  branch: string;
}

interface RowErrors {
  email?: string;
  branch?: string;
}

function rowErrors(row: DraftRow, branchNames: ReadonlySet<string>): RowErrors {
  const errors: RowErrors = {};
  const email = row.email.trim();
  if (email === '') {
    errors.email = 'Email is required';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (row.branch !== ALL_BRANCHES_LABEL && !branchNames.has(row.branch)) {
    errors.branch = 'Choose a branch.';
  }
  return errors;
}

function toInput(row: DraftRow): NotificationInput {
  return { email: row.email.trim(), branch: row.branch === ALL_BRANCHES_LABEL ? null : row.branch };
}

/** Manage notifications (capture 18): email rows, each for all branches or one branch. */
export function EditNotificationsPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'Hosting: Notifications', href: amplifyPaths.notifications(appId) },
        { text: 'Manage notifications' },
      ]}
      content={EditNotifications}
    />
  );
}

function EditNotifications({ app }: AppPageContentProps) {
  const appId = app.appId;
  const notifications = useBuildNotifications(appId);
  const branches = useAmplifyBranches(appId);
  const openedWith = freshData(notifications);
  const error = notifications.error ?? branches.error;
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Manage notifications"
        description={
          <>
            Add email notifications to notify stakeholders when a build succeeds or fails.{' '}
            <ExternalLink href={AMPLIFY_DOCS.notifications}>Learn more</ExternalLink>
          </>
        }
      />
      {error && (
        <ErrorState
          heading="Failed to load notifications"
          error={error}
          onRetry={() => {
            void notifications.refetch();
            void branches.refetch();
          }}
        />
      )}
      {!error && (!openedWith || !branches.data) && <LoadingState text="Loading notifications" />}
      {openedWith && branches.data && (
        <NotificationsForm
          appId={appId}
          openedWith={openedWith}
          branchNames={branches.data.map((branch) => branch.branchName)}
        />
      )}
    </div>
  );
}

interface NotificationsFormProps {
  appId: string;
  openedWith: BuildNotification[];
  branchNames: string[];
}

function initialRows(notifications: BuildNotification[]): DraftRow[] {
  if (notifications.length === 0) {
    return [{ key: 0, email: '', branch: ALL_BRANCHES_LABEL }];
  }
  return notifications.map((item, index) => ({
    key: index,
    email: item.email,
    branch: item.branch ?? ALL_BRANCHES_LABEL,
  }));
}

function rowId({ branch, email }: NotificationInput): string {
  return `${branch ?? ''}\n${email}`;
}

function isSameSet(values: string[], others: ReadonlySet<string>): boolean {
  return new Set(values).size === others.size && values.every((value) => others.has(value));
}

function NotificationsForm({ appId, openedWith, branchNames }: NotificationsFormProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateNotifications(appId);
  const [rows, setRows] = useState<DraftRow[]>(() => initialRows(openedWith));
  const [loaded] = useState(() => openedWith.map(({ branch, email }) => ({ branch, email })));
  const [nextKey, setNextKey] = useState(() => rows.length);
  const [showErrors, setShowErrors] = useState(false);

  const knownBranches = new Set(branchNames);
  const loadedIds = new Set(loaded.map(rowId));
  // A stored row that the user left alone is not checked
  const errors = rows.map((row) =>
    loadedIds.has(rowId(toInput(row))) ? {} : rowErrors(row, knownBranches),
  );
  const options = [ALL_BRANCHES_LABEL, ...branchNames].map((label) => ({ id: label, label }));

  function changeRow(key: number, change: Partial<DraftRow>): void {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  function addRow(): void {
    setRows((current) => [...current, { key: nextKey, email: '', branch: ALL_BRANCHES_LABEL }]);
    setNextKey(nextKey + 1);
  }

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setShowErrors(true);
    if (errors.some((error) => error.email !== undefined || error.branch !== undefined)) {
      return;
    }
    const notifications = rows.map(toInput);
    if (isSameSet(notifications.map(rowId), loadedIds)) {
      void navigate(amplifyPaths.notifications(appId));
      return;
    }
    // The API saves the difference, so an email that was added elsewhere meanwhile stays
    update.mutate(
      { notifications, loaded: { notifications: loaded } },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: 'Successfully updated notifications.' });
          void navigate(amplifyPaths.notifications(appId));
        },
      },
    );
  }

  return (
    <form className="pg-amh-stack" onSubmit={save} noValidate>
      <fieldset className="pg-amh-fieldset pg-amh-stack pg-amh-stack--medium">
        <legend className="amplify-visually-hidden">notifications</legend>
        {rows.map((row, index) => {
          const error = showErrors ? (errors[index] ?? {}) : {};
          return (
            <div key={row.key} className="pg-amh-row pg-amh-row--with-remove">
              <TextField
                label="Email"
                placeholder="example@email.com"
                value={row.email}
                hasError={error.email !== undefined}
                errorMessage={error.email}
                onChange={(event) => changeRow(row.key, { email: event.target.value })}
              />
              <Autocomplete
                label="Branch"
                labelHidden={false}
                options={options}
                value={row.branch}
                hasError={error.branch !== undefined}
                errorMessage={error.branch}
                onChange={(event) => changeRow(row.key, { branch: event.target.value })}
                onSelect={(option) => changeRow(row.key, { branch: option.label })}
                onClear={() => changeRow(row.key, { branch: '' })}
              />
              <Button
                className="pg-amh-icon-button"
                aria-label="Remove"
                onClick={() => setRows(rows.filter((candidate) => candidate.key !== row.key))}
              >
                <Icon name="trash-2" size={16} />
              </Button>
            </div>
          );
        })}
        <Button isFullWidth onClick={addRow}>
          <Icon name="plus" size={16} />
          Add new
        </Button>
      </fieldset>
      {update.isError && (
        <Alert variation="error" heading="Failed to update notifications">
          {update.error.message}
        </Alert>
      )}
      <div className="pg-amh-form-footer">
        <Divider />
        <div className="pg-amh-actions">
          <Button variation="link" onClick={() => void navigate(amplifyPaths.notifications(appId))}>
            Cancel
          </Button>
          <Button variation="primary" type="submit" isLoading={update.isPending}>
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}
