import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { usePutTablePolicy, useTablePolicy } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import { validatePolicyText } from '../create-table/create-table-model';
import { TableSettingsForm } from '../settings-pages/TableSettingsForm';
import { TableLoader } from '../TableLoader';
import { formatPolicy } from './PermissionsTab';

function policyTemplate(table: TableDetail): string {
  const accountId = table.arn.split(':')[4] ?? '';
  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: `arn:aws:iam::${accountId}:root` },
          Action: ['dynamodb:GetItem', 'dynamodb:Query'],
          Resource: table.arn,
        },
      ],
    },
    null,
    2,
  );
}

function EditPolicyForm({
  table,
  initialPolicy,
}: {
  table: TableDetail;
  initialPolicy: string | null;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putPolicy = usePutTablePolicy(table.name);
  const [text, setText] = useState(() =>
    initialPolicy ? formatPolicy(initialPolicy) : policyTemplate(table),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errorText = hasSubmitted ? validateDocument(text) : undefined;
  const permissionsPath = dynamodbPaths.table(table.name, 'permissions');

  function validateDocument(document: string): string | undefined {
    return document.trim() ? validatePolicyText(document) : 'Enter a policy.';
  }

  function save(): void {
    setHasSubmitted(true);
    if (validateDocument(text)) {
      return;
    }
    putPolicy.mutate(text.trim(), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The resource-based policy of ${table.name} was saved.`,
        });
        navigate(permissionsPath);
      },
      onError: (error) => reportError(error, 'Failed to save the resource-based policy'),
    });
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title={initialPolicy ? 'Edit resource-based policy' : 'Create resource-based policy'}
      submitLabel={initialPolicy ? 'Save changes' : 'Create policy'}
      returnTab="permissions"
      isSubmitting={putPolicy.isPending}
      onSubmit={save}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Resource-based policy" />}
            description="The policy must name the table's ARN as its resource."
          >
            Policy
          </Header>
        }
      >
        <FormField label="Policy document" stretch>
          <JsonEditor
            value={text}
            ariaLabel="Policy document"
            height={360}
            errorText={errorText}
            onChange={setText}
          />
        </FormField>
      </Container>
    </TableSettingsForm>
  );
}

function PolicyLoader({ table }: { table: TableDetail }) {
  const policy = useTablePolicy(table.name);
  if (policy.error) {
    return (
      <ResourceErrorAlert
        error={policy.error}
        resourceLabel="resource-based policy"
        onRetry={() => void policy.refetch()}
      />
    );
  }
  if (policy.isPending) {
    return <LoadingState text="Loading policy" />;
  }
  return <EditPolicyForm table={table} initialPolicy={policy.data.policy} />;
}

/** Built without a capture: creates or replaces the table's resource-based policy. */
export function EditPolicyPage() {
  return <TableLoader>{(table) => <PolicyLoader table={table} />}</TableLoader>;
}
