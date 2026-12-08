import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatJsonText, roleNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import { useFunctionPolicy, useRemovePolicyStatement } from '../lambda-queries';
import type { FunctionDetail, PolicyStatement } from '../lambda-types';

const STATEMENT_COLUMNS: TableProps.ColumnDefinition<PolicyStatement>[] = [
  { id: 'sid', header: 'Statement ID', cell: (item) => item.sid, isRowHeader: true },
  { id: 'principal', header: 'Principal', cell: (item) => item.principal || EMPTY_VALUE },
  { id: 'conditions', header: 'Conditions', cell: (item) => item.condition ?? EMPTY_VALUE },
  { id: 'action', header: 'Action', cell: (item) => item.action },
];

const NOT_EDITABLE_REASON = 'Add permissions cannot set every setting of this statement.';

function EmptyPolicy({ onAddPermissions }: { onAddPermissions: () => void }) {
  return (
    <SpaceBetween size="m">
      <Box textAlign="center" color="inherit">
        <Box variant="strong" color="inherit">
          This Lambda function&apos;s policy is empty.
        </Box>
      </Box>
      <Alert
        type="info"
        header="Switch to simple policy editor"
        action={<Button onClick={onAddPermissions}>Add individual permissions</Button>}
      >
        Add permissions to your function individually instead of creating a full JSON policy. Adding
        permissions individually gives you less flexibility to define the resources that can access
        your function.
      </Alert>
    </SpaceBetween>
  );
}

function ResourcePolicyContainer({ functionName }: { functionName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: policy, error, isPending, isFetching, refetch } = useFunctionPolicy(functionName);
  const removeStatement = useRemovePolicyStatement(functionName);
  const [selected, setSelected] = useState<PolicyStatement[]>([]);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDocumentOpen, setIsDocumentOpen] = useState(false);
  const statement = selected[0];
  const statements = policy?.statements ?? [];

  function confirmDelete(): void {
    if (!statement) return;
    removeStatement.mutate(statement.sid, {
      onSuccess: () => {
        notify({ type: 'success', content: `Statement ${statement.sid} deleted successfully.` });
        setSelected([]);
      },
      onError: (deleteError) => reportError(deleteError, 'Failed to delete the statement'),
      onSettled: () => setIsDeleteOpen(false),
    });
  }

  const header = (
    <Header
      variant="h2"
      info={<InfoLink topic="Resource-based policy statements" />}
      description="Resource-based policies grant other AWS accounts and services permissions to access your Lambda resources."
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            iconName="refresh"
            ariaLabel="Refresh policy"
            loading={isFetching && !isPending}
            onClick={() => void refetch()}
          />
          <Button disabled={!statement} onClick={() => setIsDeleteOpen(true)}>
            Delete
          </Button>
          <CopyToClipboard
            variant="button"
            copyButtonText="Copy policy"
            textToCopy={policy?.document ? formatJsonText(policy.document) : ''}
            copySuccessText="Policy copied"
            copyErrorText="Policy failed to copy"
            disabled={!policy?.document}
          />
          <Button disabled={!policy?.document} onClick={() => setIsDocumentOpen(true)}>
            View policy document
          </Button>
          <Button
            ariaLabel="Edit statement"
            disabled={!statement?.editable}
            disabledReason={statement && !statement.editable ? NOT_EDITABLE_REASON : undefined}
            onClick={() =>
              statement && navigate(lambdaPaths.editPermissions(functionName, statement.sid))
            }
          >
            Edit
          </Button>
          <Button onClick={() => navigate(lambdaPaths.addPermissions(functionName))}>
            Add permissions
          </Button>
        </SpaceBetween>
      }
    >
      Resource-based policy statements
    </Header>
  );

  return (
    <>
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
      )}
      <Table
        items={statements}
        columnDefinitions={STATEMENT_COLUMNS}
        selectionType="single"
        selectedItems={selected}
        trackBy="sid"
        loading={isPending}
        loadingText="Loading policy"
        wrapLines
        header={header}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        ariaLabels={{
          tableLabel: 'Resource-based policy statements',
          itemSelectionLabel: (_selection, item) => `Select ${item.sid}`,
          selectionGroupLabel: 'Statement selection',
        }}
        empty={
          <EmptyPolicy
            onAddPermissions={() => navigate(lambdaPaths.addPermissions(functionName))}
          />
        }
      />
      {isDeleteOpen && statement && (
        <ConfirmModal
          title={`Delete statement ${statement.sid}`}
          confirmLabel="Delete"
          loading={removeStatement.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setIsDeleteOpen(false)}
        >
          Are you sure you want to delete the statement <b>{statement.sid}</b> from the function
          policy? The principal it allows loses access to the function.
        </ConfirmModal>
      )}
      {isDocumentOpen && policy?.document && (
        <ConfirmModal
          title="Policy document"
          confirmLabel="Close"
          onConfirm={() => setIsDocumentOpen(false)}
          onDismiss={() => setIsDocumentOpen(false)}
        >
          <JsonBlock
            text={formatJsonText(policy.document)}
            label="Policy document"
            showCopyButton
          />
        </ConfirmModal>
      )}
    </>
  );
}

export function PermissionsSection({ functionDetail }: { functionDetail: FunctionDetail }) {
  const navigate = useNavigate();
  const roleName = roleNameFromArn(functionDetail.role);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button
                onClick={() => navigate(lambdaPaths.editBasicSettings(functionDetail.functionName))}
              >
                Edit
              </Button>
            }
          >
            Execution role
          </Header>
        }
      >
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'Role name',
              value: functionDetail.role ? (
                <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
      <ResourcePolicyContainer functionName={functionDetail.functionName} />
    </SpaceBetween>
  );
}
