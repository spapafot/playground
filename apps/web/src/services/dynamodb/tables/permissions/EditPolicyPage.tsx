import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../../components/ChangedPolicyAlert';
import { InfoLink } from '../../../../components/InfoLink';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isSameJson } from '../../../../utils/json';
import { dynamodbPaths } from '../../dynamodb-paths';
import { dynamodbKeys, usePutTablePolicy, useTablePolicy } from '../../dynamodb-queries';
import type { ResourcePolicy, TableDetail } from '../../dynamodb-types';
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

function EditPolicyForm({ table, openedWith }: { table: TableDetail; openedWith: ResourcePolicy }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putPolicy = usePutTablePolicy(table.name);
  const loaded = useLoadedState(dynamodbKeys.policy(table.name), openedWith);
  const [initialPolicy] = useState(openedWith.policy);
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
    if (loaded.state.policy !== null && isSameJson(loaded.state.policy, text)) {
      navigate(permissionsPath);
      return;
    }
    putPolicy.mutate(
      { policy: text.trim(), loaded: loaded.state },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The resource-based policy of ${table.name} was saved.`,
          });
          navigate(permissionsPath);
        },
        onError: (error) => {
          if (!loaded.reloadAfter(error)) {
            reportError(error, 'Failed to save the resource-based policy');
          }
        },
      },
    );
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
      {loaded.hasChanged && (
        <ChangedPolicyAlert policyName="resource-based policy" storedPolicy={loaded.state.policy} />
      )}
    </TableSettingsForm>
  );
}

function PolicyLoader({ table }: { table: TableDetail }) {
  const query = useTablePolicy(table.name);
  const { error, refetch } = query;
  const policy = freshData(query);
  if (error && !policy) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="resource-based policy"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!policy) {
    return <LoadingState text="Loading policy" />;
  }
  return <EditPolicyForm table={table} openedWith={policy} />;
}

/** Built without a capture: creates or replaces the table's resource-based policy. */
export function EditPolicyPage() {
  return <TableLoader>{(table) => <PolicyLoader table={table} />}</TableLoader>;
}
