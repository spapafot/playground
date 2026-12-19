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
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import {
  useAddUsagePlanKey,
  useRemoveUsagePlanKey,
  useUsagePlans,
} from '../usage-plans/usage-plans-queries';
import type { UsagePlan } from '../usage-plans/usage-plans-types';
import { formatQuota, formatThrottle } from '../usage-plans/usage-plan-format';
import { useApiKeyUsagePlans } from './api-keys-queries';

interface KeyRef {
  id: string;
  name: string;
}

type OpenModal = { kind: 'add' } | { kind: 'remove'; planId: string; planName: string } | null;

function AddToUsagePlanModal({
  apiKey,
  memberPlanIds,
  onDismiss,
}: {
  apiKey: KeyRef;
  memberPlanIds: string[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const plans = useUsagePlans();
  const [planId, setPlanId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const add = useAddUsagePlanKey();
  const options = (plans.data ?? [])
    .filter((plan) => !memberPlanIds.includes(plan.id))
    .map((plan) => ({ value: plan.id, label: plan.name, description: plan.id }));
  const planName = options.find((option) => option.value === planId)?.label ?? '';

  function save(): void {
    setHasSubmitted(true);
    if (!planId) return;
    add.mutate(
      { usagePlanId: planId, keyId: apiKey.id },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully added API key ${apiKey.name} to usage plan ${planName}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to add the API key to the usage plan'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Add to usage plan"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={add.isPending} onClick={save}>
              Add to usage plan
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Usage plan"
        errorText={hasSubmitted && !planId ? 'Choose a usage plan.' : undefined}
      >
        <Select
          selectedOption={options.find((option) => option.value === planId) ?? null}
          options={options}
          placeholder="Choose a usage plan"
          ariaLabel="Usage plan"
          statusType={plans.isPending ? 'loading' : plans.isError ? 'error' : 'finished'}
          loadingText="Loading usage plans"
          errorText="The usage plans could not be loaded."
          empty="No other usage plans. Create one first."
          onChange={({ detail }) => setPlanId(detail.selectedOption.value ?? null)}
        />
      </FormField>
    </Modal>
  );
}

function RemoveFromUsagePlanModal({
  apiKey,
  planId,
  planName,
  onDismiss,
}: {
  apiKey: KeyRef;
  planId: string;
  planName: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useRemoveUsagePlanKey();

  function confirm(): void {
    remove.mutate(
      { usagePlanId: planId, keyId: apiKey.id },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully removed API key ${apiKey.name} from usage plan ${planName}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to remove the API key from the usage plan'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Remove from usage plan"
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
      Remove API key {apiKey.name} from usage plan {planName}? Callers that send the key are refused
      on the plan&apos;s stages.
    </Modal>
  );
}

/** The usage plans of one API key, with Add to usage plan and Remove from usage plan. */
export function KeyUsagePlansTable({ apiKey }: { apiKey: KeyRef }) {
  const navigate = useNavigate();
  const plans = useApiKeyUsagePlans(apiKey.id);
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<UsagePlan>
        title="Usage plans"
        variant="container"
        description="The stages of these plans accept the key, within their limits."
        query={plans}
        isSelectable
        getKey={(plan) => plan.id}
        getName={(plan) => plan.name}
        getSearchTexts={(plan) => [plan.name, plan.id]}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (plan) => (
              <Link
                href={apigatewayPaths.usagePlan(plan.id)}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(apigatewayPaths.usagePlan(plan.id));
                }}
              >
                {plan.name}
              </Link>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'id', header: 'ID', cell: (plan) => plan.id },
          { id: 'throttle', header: 'Throttling', cell: (plan) => formatThrottle(plan.throttle) },
          { id: 'quota', header: 'Quota', cell: (plan) => formatQuota(plan.quota) },
        ]}
        emptyTitle="No usage plans"
        emptyDescription="Add the key to a usage plan to let it call the plan's stages."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected &&
                setModal({ kind: 'remove', planId: selected.id, planName: selected.name })
              }
            >
              Remove from usage plan
            </Button>
            <Button onClick={() => setModal({ kind: 'add' })}>Add to usage plan</Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'add' && (
        <AddToUsagePlanModal
          apiKey={apiKey}
          memberPlanIds={(plans.data ?? []).map((plan) => plan.id)}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal?.kind === 'remove' && (
        <RemoveFromUsagePlanModal
          apiKey={apiKey}
          planId={modal.planId}
          planName={modal.planName}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}
