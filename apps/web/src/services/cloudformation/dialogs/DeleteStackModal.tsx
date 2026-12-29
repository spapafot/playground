import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { cloudformationApi } from '../cloudformation-api';
import { cloudformationPaths, nameFromId } from '../cloudformation-paths';
import {
  cloudformationKeys,
  useDeleteStack,
  useStack,
  useStackResources,
} from '../cloudformation-queries';
import type { DeleteStackInput, StackDetail } from '../cloudformation-types';
import { DELETION_POLICY_URL } from '../documentation';
import { ConfirmByNameModal } from './ConfirmByNameModal';
import { type StackDialogProps, useClientRequestToken } from './stack-dialog';

type DeletionMode = 'again' | 'retain' | 'force';

interface RetryChoice {
  mode: DeletionMode;
  retained: string[];
}

function toInput({ mode, retained }: RetryChoice): Omit<DeleteStackInput, 'clientRequestToken'> {
  if (mode === 'force') return { force: true };
  return mode === 'retain' ? { retainResources: retained } : {};
}

/** The exports of the stack that other stacks import, which keep CloudFormation from deleting it. */
function useExportsInUse(stack: StackDetail | undefined): { name: string; stackNames: string[] }[] {
  const names = (stack?.outputs ?? []).flatMap(({ exportName }) => exportName ?? []);
  const imports = useQueries({
    queries: names.map((name) => ({
      queryKey: cloudformationKeys.imports(name),
      queryFn: () => cloudformationApi.listImports(name),
    })),
  });
  return names.flatMap((name, index) => {
    const query = imports[index];
    const stackNames = (query && freshData(query)) ?? [];
    return stackNames.length > 0 ? [{ name, stackNames }] : [];
  });
}

interface RetryFieldsProps {
  stack: StackDetail;
  choice: RetryChoice;
  onChange: (choice: RetryChoice) => void;
}

/** After a deletion that failed: keep the resources in its way, or give all of them up. */
function RetryFields({ stack, choice, onChange }: RetryFieldsProps) {
  const { data: resources, error, isPending, refetch } = useStackResources(stack);
  const failed = (resources ?? []).filter(({ status }) => status === 'DELETE_FAILED');

  return (
    <SpaceBetween size="m">
      {stack.statusReason && (
        <Alert type="error" header="The last deletion failed">
          {stack.statusReason}
        </Alert>
      )}
      <FormField label="Deletion options" stretch>
        <RadioGroup
          value={choice.mode}
          onChange={({ detail }) => onChange({ ...choice, mode: detail.value as DeletionMode })}
          items={[
            {
              value: 'again',
              label: 'Try the same deletion again',
              description: 'For a cause that you have removed, for example objects in a bucket.',
            },
            {
              value: 'retain',
              label: 'Delete the stack but retain resources',
              description: 'CloudFormation leaves the resources that you choose as they are.',
            },
            {
              value: 'force',
              label: 'Force delete the stack',
              description:
                'CloudFormation deletes what it can and leaves every resource that it cannot delete.',
            },
          ]}
        />
      </FormField>
      {choice.mode === 'retain' && (
        <FormField
          label="Resources to retain"
          description="Only resources whose deletion failed can be retained."
        >
          <Multiselect
            selectedOptions={choice.retained.map((value) => ({ value, label: value }))}
            options={failed.map(({ logicalId, type }) => ({
              value: logicalId,
              label: logicalId,
              description: type,
            }))}
            placeholder="Choose resources"
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading resources"
            errorText="The resources could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => {
              if (error) void refetch();
            }}
            empty="No resources whose deletion failed"
            onChange={({ detail }) =>
              onChange({
                ...choice,
                retained: detail.selectedOptions.map(({ value }) => value ?? ''),
              })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

export function DeleteStackModal({ stack, onDismiss, onStarted }: StackDialogProps) {
  const { notify } = useNotifications();
  const query = useStack(stack.id);
  // A state from minutes ago could miss the termination protection
  const current = freshData(query);
  const exportsInUse = useExportsInUse(current);
  const deleteStack = useDeleteStack(stack.id);
  const clientRequestToken = useClientRequestToken();
  const [choice, setChoice] = useState<RetryChoice>({ mode: 'again', retained: [] });
  const isRetry = current?.status === 'DELETE_FAILED';
  const isIncomplete = isRetry && choice.mode === 'retain' && choice.retained.length === 0;

  function confirm(): void {
    deleteStack.mutate(
      { ...(isRetry ? toInput(choice) : {}), clientRequestToken },
      {
        onSuccess: () => {
          notify({ type: 'info', content: `Delete initiated for ${stack.id}` });
          onStarted?.();
          onDismiss();
        },
      },
    );
  }

  return (
    <ConfirmByNameModal
      header="Delete stack?"
      name={stack.name}
      fieldLabel={`Type "${stack.name}" to confirm deletion of the stack.`}
      confirmLabel="Delete stack"
      confirmDisabled={
        !current || current.terminationProtection || exportsInUse.length > 0 || isIncomplete
      }
      isConfirming={deleteStack.isPending}
      error={dialogFailure(deleteStack.error, `Failed to delete ${stack.name}`)}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box>
        Delete stack <b>{stack.name}</b> permanently? This action cannot be undone.
      </Box>
      <Alert type="info">
        Deleting this stack will delete all stack resources. Resources will be deleted according to
        their DeletionPolicy.{' '}
        <Link href={DELETION_POLICY_URL} external variant="primary">
          Learn more
        </Link>
      </Alert>
      {query.error && (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="the stack"
          onRetry={() => void query.refetch()}
        />
      )}
      {current?.terminationProtection && (
        <Alert type="warning" header="Termination protection is activated">
          The stack cannot be deleted. Deactivate its termination protection first, with Edit
          termination protection in the Stack actions menu.
        </Alert>
      )}
      {exportsInUse.map(({ name, stackNames }) => (
        <Alert key={name} type="warning" header={`The export ${name} is in use`}>
          The stack cannot be deleted while {stackNames.join(', ')} imports this output. Delete or
          update {stackNames.length === 1 ? 'that stack' : 'those stacks'} first.
        </Alert>
      ))}
      {stack.parentId && (
        <Alert type="warning" header="This is a nested stack">
          Its root stack still expects it. Delete{' '}
          <RouterLink href={cloudformationPaths.stack(stack.rootId ?? stack.parentId)}>
            {nameFromId(stack.rootId ?? stack.parentId)}
          </RouterLink>{' '}
          instead, which deletes its nested stacks too.
        </Alert>
      )}
      {current && isRetry && <RetryFields stack={current} choice={choice} onChange={setChoice} />}
    </ConfirmByNameModal>
  );
}
