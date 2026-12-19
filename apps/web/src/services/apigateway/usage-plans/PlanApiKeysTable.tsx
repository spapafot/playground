import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useApiKeys } from '../api-keys/api-keys-queries';
import { apigatewayPaths } from '../apigateway-paths';
import { useAddUsagePlanKey, useRemoveUsagePlanKey, useUsagePlanKeys } from './usage-plans-queries';
import type { UsagePlan, UsagePlanKey } from './usage-plans-types';

type OpenModal = { kind: 'add' } | { kind: 'remove'; keyId: string; keyName: string } | null;

function formatCount(count: number | null): string {
  return count === null ? EMPTY_VALUE : count.toLocaleString('en-US');
}

function AddApiKeyModal({
  plan,
  memberKeyIds,
  onDismiss,
}: {
  plan: UsagePlan;
  memberKeyIds: string[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const apiKeys = useApiKeys();
  const add = useAddUsagePlanKey();
  const [keyId, setKeyId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const options = (apiKeys.data ?? [])
    .filter((key) => !memberKeyIds.includes(key.id))
    .map((key) => ({ value: key.id, label: key.name || key.id, description: key.id }));
  const keyName = options.find((option) => option.value === keyId)?.label ?? '';

  function save(): void {
    setHasSubmitted(true);
    if (!keyId) return;
    add.mutate(
      { usagePlanId: plan.id, keyId },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully added API key ${keyName} to usage plan ${plan.name}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to add the API key'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Add API key"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={add.isPending} onClick={save}>
              Add API key
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="API key"
        errorText={hasSubmitted && !keyId ? 'Choose an API key.' : undefined}
      >
        <Select
          selectedOption={options.find((option) => option.value === keyId) ?? null}
          options={options}
          placeholder="Choose an API key"
          ariaLabel="API key"
          filteringType="auto"
          statusType={apiKeys.isPending ? 'loading' : apiKeys.isError ? 'error' : 'finished'}
          loadingText="Loading API keys"
          errorText="The API keys could not be loaded."
          empty="No other API keys. Create one first."
          onChange={({ detail }) => setKeyId(detail.selectedOption.value ?? null)}
        />
      </FormField>
    </Modal>
  );
}

function RemoveApiKeyModal({
  plan,
  keyId,
  keyName,
  onDismiss,
}: {
  plan: UsagePlan;
  keyId: string;
  keyName: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useRemoveUsagePlanKey();

  function confirm(): void {
    remove.mutate(
      { usagePlanId: plan.id, keyId },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully removed API key ${keyName} from usage plan ${plan.name}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to remove the API key'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Remove API key"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={remove.isPending} onClick={confirm}>
              Remove
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Remove API key {keyName} from usage plan {plan.name}? Callers that send the key are refused on
      the plan&apos;s stages.
    </Modal>
  );
}

/** The plan's API keys with today's usage, with Add API key and Remove. */
export function PlanApiKeysTable({ plan }: { plan: UsagePlan }) {
  const navigate = useNavigate();
  const keys = useUsagePlanKeys(plan.id);
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<UsagePlanKey>
        title="API keys"
        variant="container"
        description="Usage counts the requests of today (UTC) that reached the plan's stages."
        query={keys}
        isSelectable
        getKey={(key) => key.id}
        getName={(key) => key.name || key.id}
        getSearchTexts={(key) => [key.name, key.id]}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (key) => (
              <Link
                href={apigatewayPaths.apiKey(key.id)}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(apigatewayPaths.apiKey(key.id));
                }}
              >
                {key.name || key.id}
              </Link>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'id', header: 'API key ID', cell: (key) => key.id },
          { id: 'used', header: 'Used today', cell: (key) => formatCount(key.usedToday) },
          { id: 'remaining', header: 'Remaining quota', cell: (key) => formatCount(key.remaining) },
        ]}
        emptyTitle="No API keys"
        emptyDescription="Add an API key to let its callers reach the plan's stages."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Remove API key"
              disabled={!selected}
              onClick={() =>
                selected &&
                setModal({
                  kind: 'remove',
                  keyId: selected.id,
                  keyName: selected.name || selected.id,
                })
              }
            >
              Remove
            </Button>
            <Button onClick={() => setModal({ kind: 'add' })}>Add API key</Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'add' && (
        <AddApiKeyModal
          plan={plan}
          memberKeyIds={(keys.data ?? []).map((key) => key.id)}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal?.kind === 'remove' && (
        <RemoveApiKeyModal
          plan={plan}
          keyId={modal.keyId}
          keyName={modal.keyName}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}
