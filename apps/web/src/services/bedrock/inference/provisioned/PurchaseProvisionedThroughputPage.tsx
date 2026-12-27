import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications } from '../../../../shell/notifications';
import { toTagMap } from '../../../../utils/tags';
import { hasErrors } from '../../components/form-errors';
import { JobForm } from '../../components/JobForm';
import { ModelSelectField } from '../../components/ModelSelectField';
import { inferencePaths } from '../inference-paths';
import { usePurchaseProvisionedThroughput } from '../inference-queries';
import type { CommitmentTerm } from '../inference-types';
import { ConfirmPurchaseModal } from './ConfirmPurchaseModal';
import { NoCapacityAlert } from './NoCapacityAlert';
import {
  canBeProvisioned,
  type Purchase,
  type PurchaseFormValues,
  THROUGHPUT_NAME_CONSTRAINT,
  toPurchase,
  validatePurchase,
} from './purchase-form';
import { COMMITMENT_TERM_LABELS } from './throughput-format';

const PURCHASE_LABEL = 'Purchase Provisioned Throughput';

const INITIAL_VALUES: PurchaseFormValues = {
  name: '',
  model: null,
  commitmentTerm: null,
  modelUnits: '1',
  tags: [],
};

const TERM_OPTIONS = Object.entries(COMMITMENT_TERM_LABELS).map(([value, label]) => ({
  value,
  label,
}));

/** Built without a capture, from the steps in the AWS docs. */
export function PurchaseProvisionedThroughputPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const purchaseThroughput = usePurchaseProvisionedThroughput();
  const [values, setValues] = useState(INITIAL_VALUES);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [confirmingPurchase, setConfirmingPurchase] = useState<Purchase | null>(null);
  const errors = validatePurchase(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<PurchaseFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function review(): void {
    setHasSubmitted(true);
    if (!hasErrors(errors)) setConfirmingPurchase(toPurchase(values));
  }

  function confirmPurchase({ model, ...details }: Purchase): void {
    purchaseThroughput.mutate(
      { ...details, modelId: model.modelId, tags: toTagMap(values.tags) },
      {
        onSuccess: ({ name }) => {
          notify({ type: 'success', content: `Provisioned Throughput ${name} purchased.` });
          navigate(inferencePaths.throughputs);
        },
        // The reason shows above the buttons of the form, where the user can act on it
        onError: () => setConfirmingPurchase(null),
      },
    );
  }

  return (
    <>
      <JobForm
        title={PURCHASE_LABEL}
        infoTopic={PURCHASE_LABEL}
        description="Provisioned Throughput allows you to have dedicated capacity to deploy your models."
        submitLabel={PURCHASE_LABEL}
        cancelHref={inferencePaths.throughputs}
        isSubmitting={purchaseThroughput.isPending}
        errorText={purchaseThroughput.error?.message}
        onSubmit={review}
      >
        <NoCapacityAlert />
        <Container header={<Header variant="h2">Provisioned Throughput details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Provisioned Throughput name"
              constraintText={THROUGHPUT_NAME_CONSTRAINT}
              errorText={shownErrors?.name}
            >
              <Input
                value={values.name}
                placeholder="Enter a name"
                invalid={Boolean(shownErrors?.name)}
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
            <FormField
              label="Select model"
              description="Only models that support Provisioned Throughput are listed."
              constraintText={values.model && `Model ID: ${values.model.model.modelId}`}
              errorText={shownErrors?.model}
            >
              <ModelSelectField
                value={values.model}
                onChange={(model) => change({ model })}
                filterModel={canBeProvisioned}
                choosesInference={false}
              />
            </FormField>
            <ExpandableSection headerText="Tags">
              <TagsEditor
                tags={values.tags}
                onChange={(tags) => change({ tags })}
                keyErrors={shownErrors?.tags}
              />
            </ExpandableSection>
          </SpaceBetween>
        </Container>
        <Container header={<Header variant="h2">Commitment term & model units</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Select commitment term"
              description="How long you commit to the Provisioned Throughput. The emulator has no model units without a commitment."
              errorText={shownErrors?.commitmentTerm}
            >
              <Select
                selectedOption={
                  TERM_OPTIONS.find(({ value }) => value === values.commitmentTerm) ?? null
                }
                options={TERM_OPTIONS}
                placeholder="Choose a term"
                invalid={Boolean(shownErrors?.commitmentTerm)}
                onChange={({ detail }) =>
                  change({ commitmentTerm: detail.selectedOption.value as CommitmentTerm })
                }
              />
            </FormField>
            <FormField
              label="Model units"
              description="A model unit gives a model a fixed number of input and output tokens per minute."
              errorText={shownErrors?.modelUnits}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={values.modelUnits}
                invalid={Boolean(shownErrors?.modelUnits)}
                onChange={({ detail }) => change({ modelUnits: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </JobForm>
      {confirmingPurchase && (
        <ConfirmPurchaseModal
          purchase={confirmingPurchase}
          isPurchasing={purchaseThroughput.isPending}
          onConfirm={() => confirmPurchase(confirmingPurchase)}
          onDismiss={() => setConfirmingPurchase(null)}
        />
      )}
    </>
  );
}
