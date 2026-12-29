import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { useNotifications } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import {
  type PurchaseForm,
  NEW_PURCHASE_FORM,
  toPurchaseInput,
  validatePurchaseForm,
} from './purchase-form';
import { useReservedOfferings, usePurchaseReservedInstance } from './reservations-queries';
import { ReserveInstanceStep } from './ReserveInstanceStep';
import { ReviewPurchaseStep } from './ReviewPurchaseStep';

const OPTIONS_STEP = 0;
const REVIEW_STEP = 1;

export function PurchaseReservedInstancePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const purchase = usePurchaseReservedInstance();
  const [form, setForm] = useState<PurchaseForm>(NEW_PURCHASE_FORM);
  const [isAcknowledged, setAcknowledged] = useState(false);
  const [hasTriedPurchase, setTriedPurchase] = useState(false);
  // From the click until the page is gone: a second purchase would cost twice, and nobody can
  // delete it. The purchase itself is over before the list page has loaded
  const [isPurchasing, setPurchasing] = useState(false);
  const offerings = useReservedOfferings(form.product);
  const { offering, errors } = validatePurchaseForm(form, offerings.data);
  const isValid = Object.values(errors).every((error) => error === null);
  const steps = useWizardSteps(() => isValid && offering !== undefined, REVIEW_STEP);

  function goTo(stepIndex: number): void {
    // A purchase on its way goes through, so its terms must stay on the screen
    if (isPurchasing) return;
    // Another look at the terms is another decision
    setAcknowledged(false);
    setTriedPurchase(false);
    purchase.reset();
    steps.navigate(stepIndex);
  }

  function submit(): void {
    setTriedPurchase(true);
    if (!isAcknowledged || isPurchasing || !offering) return;
    setPurchasing(true);
    purchase.mutate(toPurchaseInput(form, offering), {
      onSuccess: (reservation) => {
        notify({
          type: 'success',
          content: `Successfully purchased ${reservation.reservedInstanceId}.`,
        });
        navigate(rdsPaths.reservedInstances);
      },
      onError: () => setPurchasing(false),
    });
  }

  const wizardSteps: WizardProps.Step[] = [
    {
      title: 'Reserve DB instance',
      description:
        'Reserved DB instances provide you with a significant discount compared to on-demand DB instance pricing. You can reserve a DB instance for a 1 or 3 year term.',
      content: (
        <ReserveInstanceStep
          form={form}
          offerings={offerings}
          errors={steps.showsErrors(OPTIONS_STEP) ? errors : null}
          onChange={(changes) => setForm((current) => ({ ...current, ...changes }))}
        />
      ),
    },
    {
      title: 'Review and purchase',
      errorText: purchase.error?.message,
      content: offering && (
        <ReviewPurchaseStep
          form={form}
          offering={offering}
          isAcknowledged={isAcknowledged}
          showError={hasTriedPurchase}
          onAcknowledge={setAcknowledged}
          onEdit={() => goTo(OPTIONS_STEP)}
        />
      ),
    },
  ];

  return (
    <FormWizard
      steps={wizardSteps}
      activeStepIndex={steps.activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText="Purchase"
      isLoadingNextStep={isPurchasing}
      onNavigate={({ detail }) => goTo(detail.requestedStepIndex)}
      onCancel={() => navigate(rdsPaths.reservedInstances)}
      onSubmit={submit}
    />
  );
}
