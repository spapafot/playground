import {
  Alert,
  Button,
  Heading,
  Menu,
  MenuButton,
  MenuItem,
  SwitchField,
  TextField,
} from '@aws-amplify/ui-react';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useAmplifyBranches, useDeleteAmplifyBranch } from '../amplify-queries';
import type { AmplifyBranch } from '../amplify-types';
import { AMPLIFY_DOCS } from '../hosting/amplify-docs';
import { AppPage, type AppPageContentProps } from '../hosting/AppPage';
import { AddBranchDialog } from '../overview/AddBranchDialog';
import {
  AmplifyDialog,
  AmplifyTable,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  PageHeading,
  useAmplifyToast,
  type AmplifyTableColumn,
} from '../ui';
import { urlPrefixError } from './settings-format';
import { useUpdateBranchSettings } from './settings-queries';

const CONFIRM_WORD = 'delete';

function skewLabel(enabled: boolean): string {
  return enabled ? 'Enabled' : 'Disabled';
}

/** Capture 14's column widths at 1440 px: the radio column, then 287, 304 and the rest. */
const BRANCH_COLUMN_WIDTH = 287;
const URL_PREFIX_COLUMN_WIDTH = 304;

const COLUMNS: readonly AmplifyTableColumn<AmplifyBranch>[] = [
  {
    id: 'branchName',
    header: 'Branch',
    width: BRANCH_COLUMN_WIDTH,
    cell: (branch) => branch.branchName,
    sortValue: (branch) => branch.branchName,
  },
  {
    id: 'displayName',
    header: 'URL Prefix',
    width: URL_PREFIX_COLUMN_WIDTH,
    cell: (branch) => branch.displayName,
    sortValue: (branch) => branch.displayName,
  },
  {
    id: 'skewProtection',
    header: 'Skew protection',
    headerInfo: <ExternalLink href={AMPLIFY_DOCS.skewProtection}>info</ExternalLink>,
    cell: (branch) => skewLabel(branch.enableSkewProtection),
    sortValue: (branch) => skewLabel(branch.enableSkewProtection),
  },
];

type BranchDialog = 'add' | 'edit' | null;

/** Branch settings (capture 14) with Add branch and the Actions menu (built without a capture). */
export function BranchSettingsPage() {
  return <AppPage crumbs={[{ text: 'App settings: Branch settings' }]} content={BranchSettings} />;
}

function BranchSettings({ app }: AppPageContentProps) {
  const appId = app.appId;
  const branches = useAmplifyBranches(appId);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [dialog, setDialog] = useState<BranchDialog>(null);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const selected = branches.data?.find((branch) => branch.branchName === selectedName);

  return (
    <div className="pg-amh-stack">
      <PageHeading title="Branch settings" />
      <div className="pg-amh-card-heading">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          Branches
        </Heading>
        <div className="pg-amh-actions">
          <Menu
            menuAlign="end"
            isDisabled={!selected}
            trigger={
              <MenuButton isDisabled={!selected} aria-label="Actions">
                Actions
                <Icon name="chevron-down" size={16} />
              </MenuButton>
            }
          >
            <MenuItem onClick={() => setDialog('edit')}>Edit</MenuItem>
            <MenuItem onClick={() => setDeletingName(selectedName)}>Delete</MenuItem>
          </Menu>
          <Button onClick={() => setDialog('add')}>Add branch</Button>
        </div>
      </div>
      {branches.isError ? (
        <ErrorState
          heading="Failed to load branches"
          error={branches.error}
          onRetry={() => void branches.refetch()}
        />
      ) : (
        <AmplifyTable<AmplifyBranch>
          look="tanstack"
          ariaLabel="Branches"
          columns={COLUMNS}
          items={branches.data ?? []}
          getRowId={(branch) => branch.branchName}
          getRowLabel={(branch) => branch.branchName}
          selection="single"
          selectedIds={selected ? [selected.branchName] : []}
          onSelectionChange={(ids) => setSelectedName(ids[0] ?? null)}
          loading={branches.isPending}
          loadingText="Loading branches"
          emptyText="No branches"
        />
      )}
      <AddBranchDialog appId={appId} open={dialog === 'add'} onClose={() => setDialog(null)} />
      {dialog === 'edit' && selected && (
        <EditBranchDialog
          appId={appId}
          branch={selected}
          branches={branches.data ?? []}
          onClose={() => setDialog(null)}
        />
      )}
      {deletingName && (
        <DeleteBranchDialog
          appId={appId}
          branchName={deletingName}
          onClose={(deleted) => {
            setDeletingName(null);
            if (deleted) {
              setSelectedName(null);
            }
          }}
        />
      )}
    </div>
  );
}

interface EditBranchDialogProps {
  appId: string;
  branch: AmplifyBranch;
  branches: AmplifyBranch[];
  onClose: () => void;
}

function takenBy(branches: AmplifyBranch[], branch: AmplifyBranch, prefix: string) {
  const wanted = prefix.toLowerCase();
  return branches.find(
    (other) => other.branchName !== branch.branchName && other.displayName.toLowerCase() === wanted,
  );
}

function EditBranchDialog({ appId, branch, branches, onClose }: EditBranchDialogProps) {
  const toast = useAmplifyToast();
  const update = useUpdateBranchSettings(appId);
  const [displayName, setDisplayName] = useState(branch.displayName);
  const [skewProtection, setSkewProtection] = useState(branch.enableSkewProtection);
  const [showErrors, setShowErrors] = useState(false);
  const owner = takenBy(branches, branch, displayName);
  const problem =
    urlPrefixError(displayName) ??
    (owner
      ? `The URL prefix ${displayName} is taken by the branch ${owner.branchName}.`
      : undefined);
  const error = showErrors ? problem : undefined;

  function save(): void {
    setShowErrors(true);
    if (problem) {
      return;
    }
    const input = {
      ...(displayName !== branch.displayName ? { displayName } : {}),
      ...(skewProtection !== branch.enableSkewProtection
        ? { enableSkewProtection: skewProtection }
        : {}),
    };
    if (Object.keys(input).length === 0) {
      onClose();
      return;
    }
    update.mutate(
      { branchName: branch.branchName, input },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: `Successfully updated ${branch.branchName}.` });
          onClose();
        },
      },
    );
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Edit branch"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button variation="primary" isLoading={update.isPending} onClick={save}>
              Save
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <TextField label="Branch" value={branch.branchName} isReadOnly />
        <TextField
          label="URL Prefix"
          data-autofocus
          value={displayName}
          descriptiveText="Names the branch's site: http://<URL prefix>.<app id>.localhost."
          hasError={error !== undefined}
          errorMessage={error}
          onChange={(event) => setDisplayName(event.target.value)}
        />
        <SwitchField
          label={skewLabel(skewProtection)}
          labelPosition="end"
          isChecked={skewProtection}
          onChange={(event) => setSkewProtection(event.target.checked)}
          descriptiveText="Skew protection"
        />
        {update.isError && (
          <Alert variation="error" heading="Failed to update the branch">
            {update.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}

interface DeleteBranchDialogProps {
  appId: string;
  branchName: string;
  onClose: (deleted: boolean) => void;
}

function DeleteBranchDialog({ appId, branchName, onClose }: DeleteBranchDialogProps) {
  const toast = useAmplifyToast();
  const remove = useDeleteAmplifyBranch(appId);
  const [confirmation, setConfirmation] = useState('');
  return (
    <AmplifyDialog
      open
      onClose={() => onClose(false)}
      heading="Delete this branch?"
      footer={
        <>
          <Button onClick={() => onClose(false)}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="destructive"
              isDisabled={confirmation !== CONFIRM_WORD}
              isLoading={remove.isPending}
              onClick={() =>
                remove.mutate(branchName, {
                  onSuccess: () => {
                    toast.show({ type: 'success', message: `Successfully deleted ${branchName}.` });
                    onClose(true);
                  },
                })
              }
            >
              Delete branch
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <TextField
          label={`To confirm this deletion type "${CONFIRM_WORD}" in the field`}
          placeholder={CONFIRM_WORD}
          autoComplete="off"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {remove.isError && (
          <Alert variation="error" heading="Failed to delete the branch">
            {remove.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}
