import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { FormModal } from '../../../components/FormModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { QueryState } from '../components/QueryState';
import { formatJsonText } from '../lambda-format';
import {
  useDeleteWebPolicy,
  usePutWebPolicy,
  useWebPolicy,
  webKeys,
  type WebFunctionDetail,
} from './web-functions-api';

function starterPolicy(functionArn: string): string {
  const accountId = functionArn.split(':')[4] ?? '';
  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowAccountInvoke',
          Effect: 'Allow',
          Principal: { AWS: `arn:aws:iam::${accountId}:root` },
          Action: 'lambda:InvokeWebFunction',
          Resource: functionArn,
        },
      ],
    },
    null,
    2,
  );
}

function isJsonObject(text: string): boolean {
  try {
    return typeof JSON.parse(text) === 'object';
  } catch {
    return false;
  }
}

function EditPolicyModal({
  webFunction,
  policy,
  onDismiss,
}: {
  webFunction: WebFunctionDetail;
  policy: string | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const putPolicy = usePutWebPolicy(webFunction.name);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(webKeys.policy(webFunction.name), policy);
  const [text, setText] = useState(
    policy ? formatJsonText(policy) : starterPolicy(webFunction.arn),
  );
  const isValid = isJsonObject(text);

  function save(): void {
    const input = { policy: text, loaded };
    putPolicy.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The resource-based policy of ${webFunction.name} was saved.`,
        });
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit resource-based policy"
      saveLabel="Save"
      saveDisabled={!isValid}
      saving={putPolicy.isPending}
      error={saveFailure(putPolicy.error, 'Failed to save the policy')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedPolicyAlert policyName="resource-based policy" storedPolicy={loaded} />
        )}
        <FormField
          label="Policy document"
          errorText={isValid ? undefined : 'The policy must be a JSON document.'}
        >
          <JsonEditor value={text} onChange={setText} ariaLabel="Policy document" />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/** The Permissions tab: who may call the function's AWS IAM endpoints. */
export function ResourcePolicySection({ webFunction }: { webFunction: WebFunctionDetail }) {
  const query = useWebPolicy(webFunction.name);
  const deletePolicy = useDeleteWebPolicy(webFunction.name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <QueryState query={query} resourceLabel="resource-based policy">
      {(policy) => (
        <Container
          header={
            <Header
              variant="h2"
              description="Grants other accounts and roles permission to call the function's AWS IAM endpoints."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button disabled={!policy} onClick={() => setIsDeleting(true)}>
                    Delete
                  </Button>
                  <Button onClick={() => setIsEditing(true)}>
                    {policy ? 'Edit' : 'Add policy'}
                  </Button>
                </SpaceBetween>
              }
            >
              Resource-based policy
            </Header>
          }
        >
          {policy ? (
            <JsonBlock text={formatJsonText(policy)} label="Resource-based policy" />
          ) : (
            <Box color="text-body-secondary">This function has no resource-based policy.</Box>
          )}
          {isEditing && (
            <EditPolicyModal
              webFunction={webFunction}
              policy={policy}
              onDismiss={() => setIsEditing(false)}
            />
          )}
          {isDeleting && (
            <ConfirmModal
              title="Delete resource-based policy"
              confirmLabel="Delete"
              loading={deletePolicy.isPending}
              onDismiss={() => setIsDeleting(false)}
              onConfirm={() =>
                deletePolicy.mutate(undefined, {
                  onSuccess: () =>
                    notify({ type: 'success', content: 'The resource-based policy was deleted.' }),
                  onError: (error) => reportError(error, 'Failed to delete the policy'),
                  onSettled: () => setIsDeleting(false),
                })
              }
            >
              Only the function's own account can call its AWS IAM endpoints after this.
            </ConfirmModal>
          )}
        </Container>
      )}
    </QueryState>
  );
}
