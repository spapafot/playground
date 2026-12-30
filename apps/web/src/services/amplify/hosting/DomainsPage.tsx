import {
  Alert,
  Badge,
  Button,
  Card,
  Heading,
  Menu,
  MenuButton,
  MenuItem,
  Text,
} from '@aws-amplify/ui-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { useEditForm } from '../../../api/use-edit-form';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { isSameValue } from '../../../utils/changed-fields';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyBranches } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import {
  AmplifyDialog,
  AmplifyTable,
  CardField,
  ChangedElsewhereWarning,
  ErrorState,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
  StatusLabel,
  useAmplifyToast,
  type AmplifyTableColumn,
} from '../ui';
import { productionBranchOf } from '../overview/production-branch';
import { AppPage, type AppPageContentProps } from './AppPage';
import {
  describeSubDomainSave,
  domainStatusLabel,
  domainStatusTone,
  reapplySubDomains,
  subDomainDrafts,
  subDomainInputs,
} from './domain-model';
import { DomainsDescription } from './DomainsDescription';
import {
  hostingQueryKeys,
  useCustomDomains,
  useDeleteDomain,
  useUpdateDomain,
} from './hosting-queries';
import type { CustomDomain } from './hosting-types';
import { SubDomainRows, subDomainRowsValid } from './SubDomainRows';

/** The console's name for the default domain card. */
const DEFAULT_DOMAIN_TITLE = 'amplifyapp.com';
const PAGE_SIZE = 15;
const MISSING = '-';
const NEVER_VERIFIED =
  'The emulator does not finish the verification, so the domain stays in this state.';

interface DomainRow {
  url: string;
  branchName: string;
  redirectsTo: string;
}

const COLUMNS: readonly AmplifyTableColumn<DomainRow>[] = [
  { id: 'url', header: 'URL', cell: (row) => row.url, sortValue: (row) => row.url },
  {
    id: 'branch',
    header: 'Branch',
    cell: (row) => row.branchName,
    sortValue: (row) => row.branchName,
  },
  {
    id: 'redirectsTo',
    header: 'Redirects to',
    cell: (row) => row.redirectsTo,
    sortValue: (row) => row.redirectsTo,
  },
];

/** Custom domains (capture 19): the default domain card, then one card per custom domain. */
export function DomainsPage() {
  return <AppPage crumbs={[{ text: 'Hosting: Domain management' }]} content={Domains} />;
}

function Domains({ app }: AppPageContentProps) {
  const appId = app.appId;
  const navigate = useNavigate();
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Custom domains"
        description={<DomainsDescription />}
        actions={
          <Button variation="primary" onClick={() => void navigate(amplifyPaths.addDomain(appId))}>
            Add domain
          </Button>
        }
      />
      <DefaultDomainCard app={app} />
      <CustomDomainCards app={app} />
    </div>
  );
}

interface DomainCardProps {
  title: string;
  status: { tone: 'success' | 'error' | 'pending'; label: string };
  statusReason?: string | null;
  /** What the status means in the emulator. */
  note?: string | null;
  rows: DomainRow[];
  loading?: boolean;
  actions?: ReactNode;
}

function DomainCard({
  title,
  status,
  statusReason,
  note,
  rows,
  loading,
  actions,
}: DomainCardProps) {
  return (
    <Card variation="elevated" aria-label={title} as="section">
      <div className="pg-amh-card-body">
        <div className="pg-amh-card-heading">
          <div className="pg-amh-card-heading__title">
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
              {title}
            </Heading>
            <Badge size="large">{rows.length}</Badge>
          </div>
          {actions}
        </div>
        <div className="pg-amh-domain-status">
          <CardField label="Status">
            <StatusLabel status={status.tone}>{status.label}</StatusLabel>
            {statusReason && <Text variation="error">{statusReason}</Text>}
            {note && <Text variation="secondary">{note}</Text>}
          </CardField>
        </div>
        <AmplifyTable<DomainRow>
          look="mrt"
          ariaLabel={`${title} URLs`}
          columns={COLUMNS}
          items={rows}
          getRowId={(row) => row.url}
          loading={loading}
          defaultPageSize={PAGE_SIZE}
        />
      </div>
    </Card>
  );
}

function DefaultDomainCard({ app }: { app: AmplifyApp }) {
  const branches = useAmplifyBranches(app.appId);
  if (branches.isError) {
    return (
      <ErrorState
        heading="Failed to load branches"
        error={branches.error}
        onRetry={() => void branches.refetch()}
      />
    );
  }
  const rows = (branches.data ?? []).flatMap((branch) =>
    branch.siteUrl
      ? [{ url: branch.siteUrl, branchName: branch.branchName, redirectsTo: MISSING }]
      : [],
  );
  return (
    <DomainCard
      title={DEFAULT_DOMAIN_TITLE}
      status={{ tone: 'success', label: 'Available' }}
      rows={rows}
      loading={branches.isPending}
    />
  );
}

function CustomDomainCards({ app }: { app: AmplifyApp }) {
  const appId = app.appId;
  const domains = useCustomDomains(appId);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [toManage, setToManage] = useState<string | null>(null);
  if (domains.isPending) {
    return <LoadingState text="Loading domains" />;
  }
  if (domains.isError) {
    return (
      <ErrorState
        heading="Failed to load domains"
        error={domains.error}
        onRetry={() => void domains.refetch()}
      />
    );
  }
  return (
    <>
      {domains.data.map((domain) => (
        <DomainCard
          key={domain.domainName}
          title={domain.domainName}
          status={{
            tone: domainStatusTone(domain.domainStatus),
            label: domainStatusLabel(domain.domainStatus),
          }}
          statusReason={domain.domainStatus === 'FAILED' ? domain.statusReason : null}
          note={domain.domainStatus === 'PENDING_VERIFICATION' ? NEVER_VERIFIED : null}
          rows={domainRows(domain)}
          actions={
            <Menu
              menuAlign="end"
              trigger={
                <MenuButton>
                  Actions
                  <Icon name="chevron-down" size={16} />
                </MenuButton>
              }
            >
              <MenuItem onClick={() => setToManage(domain.domainName)}>Manage subdomains</MenuItem>
              <MenuItem onClick={() => setToDelete(domain.domainName)}>Delete domain</MenuItem>
            </Menu>
          }
        />
      ))}
      {toManage && (
        <ManageSubdomainsDialog
          app={app}
          domainName={toManage}
          openedWith={domains.data}
          onClose={() => setToManage(null)}
        />
      )}
      <DeleteDomainDialog appId={appId} domainName={toDelete} onClose={() => setToDelete(null)} />
    </>
  );
}

function domainRows(domain: CustomDomain): DomainRow[] {
  return domain.subDomains.map((subDomain) => ({
    url: subDomain.url,
    branchName: subDomain.branchName,
    redirectsTo: subDomain.redirectsTo ?? MISSING,
  }));
}

interface ManageSubdomainsDialogProps {
  app: AmplifyApp;
  domainName: string;
  /** The domains of the app when the dialog opened. */
  openedWith: CustomDomain[];
  onClose: () => void;
}

/**
 * Manage subdomains (built without a capture): the domain's subdomain rows. Saving calls
 * UpdateDomainAssociation, which the emulator does not implement yet: the dialog then shows the
 * unsupported state, and works as soon as the emulator does.
 */
function ManageSubdomainsDialog({
  app,
  domainName,
  openedWith,
  onClose,
}: ManageSubdomainsDialogProps) {
  const toast = useAmplifyToast();
  const branches = useAmplifyBranches(app.appId);
  const update = useUpdateDomain(app.appId);
  const {
    opened,
    values: { rows },
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(
    hostingQueryKeys.domains(app.appId),
    openedWith,
    (domains) => ({
      rows: subDomainDrafts(domains.find((domain) => domain.domainName === domainName)),
    }),
    {
      reapply: (before, current, reopened) => ({
        rows: reapplySubDomains(before.rows, current.rows, reopened.rows),
      }),
    },
  );
  const [showErrors, setShowErrors] = useState(false);
  const branchList = branches.data ?? [];
  const defaultBranch = productionBranchOf(app, branchList)?.branchName ?? '';
  const nextSave = describeSubDomainSave(rows, opened.rows);

  function save(): void {
    setShowErrors(true);
    if (!subDomainRowsValid(rows)) {
      return;
    }
    const subDomains = subDomainInputs(rows);
    const loaded = { subDomains: subDomainInputs(opened.rows) };
    if (isSameValue(subDomains, loaded.subDomains)) {
      onClose();
      return;
    }
    update.mutate(
      { domainName, change: { subDomains, loaded } },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: `Successfully updated ${domainName}.` });
          onClose();
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Manage subdomains"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="primary"
              isDisabled={!branches.data}
              isLoading={update.isPending}
              onClick={save}
            >
              Save
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <section className="pg-amh-stack pg-amh-stack--medium" aria-label="Subdomains">
        <Text>{domainName}</Text>
        {branches.isError ? (
          <ErrorState
            heading="Failed to load branches"
            error={branches.error}
            onRetry={() => void branches.refetch()}
          />
        ) : (
          <SubDomainRows
            rows={rows}
            branchNames={branchList.map((branch) => branch.branchName)}
            defaultBranch={defaultBranch}
            showErrors={showErrors}
            onChange={(newRows) => change({ rows: newRows })}
          />
        )}
        {hasChanged && (
          <ChangedElsewhereWarning setting="The subdomains">
            The ones that you left alone are the new ones.
            {nextSave && ` Saving again ${nextSave}.`}
          </ChangedElsewhereWarning>
        )}
        {update.isError && !isChangedSinceOpened(update.error) && (
          <ErrorState heading="Failed to update the subdomains" error={update.error} />
        )}
      </section>
    </AmplifyDialog>
  );
}

interface DeleteDomainDialogProps {
  appId: string;
  domainName: string | null;
  onClose: () => void;
}

function DeleteDomainDialog({ appId, domainName, onClose }: DeleteDomainDialogProps) {
  const toast = useAmplifyToast();
  const remove = useDeleteDomain(appId);

  function close(): void {
    remove.reset();
    onClose();
  }

  function confirm(): void {
    if (!domainName) {
      return;
    }
    remove.mutate(domainName, {
      onSuccess: () => {
        toast.show({ type: 'success', message: `Successfully deleted ${domainName}.` });
        close();
      },
    });
  }

  return (
    <AmplifyDialog
      open={domainName !== null}
      onClose={close}
      heading="Delete domain?"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <DoubleClickGuard>
            <Button variation="destructive" isLoading={remove.isPending} onClick={confirm}>
              Delete
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <Text>{domainName} and its subdomains stop serving the app. The rewrite rules stay.</Text>
        {remove.isError && (
          <Alert variation="error" heading="Failed to delete the domain">
            {remove.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}
