import { parseWholeNumber } from '../../../utils/duration';
import { countError, findOffering, reservedInstanceIdError } from './reservations-format';
import type { PurchaseReservedInstanceInput, ReservedOffering } from './reservations-types';

export type ReservedDeployment = 'multi' | 'single';

/** The terms that the user has chosen; null for each one that is still open. */
export interface PurchaseForm {
  product: string | null;
  instanceClass: string | null;
  deployment: ReservedDeployment | null;
  durationSeconds: number | null;
  offeringType: string | null;
  count: string;
  reservedInstanceId: string;
}

export const NEW_PURCHASE_FORM: PurchaseForm = {
  product: null,
  instanceClass: null,
  deployment: null,
  durationSeconds: null,
  offeringType: null,
  count: '1',
  reservedInstanceId: '',
};

export type PurchaseFormErrors = Record<keyof PurchaseForm, string | null>;

const NO_OFFERING = 'RDS has no offering with these terms. Choose other terms.';

/** The offering with the chosen terms, and what each field still needs. */
export function validatePurchaseForm(
  form: PurchaseForm,
  offerings: readonly ReservedOffering[] | undefined,
): { offering: ReservedOffering | undefined; errors: PurchaseFormErrors } {
  const { instanceClass, deployment, durationSeconds, offeringType } = form;
  const isComplete =
    instanceClass !== null &&
    deployment !== null &&
    durationSeconds !== null &&
    offeringType !== null;
  const offering = isComplete
    ? findOffering(offerings ?? [], {
        instanceClass,
        multiAZ: deployment === 'multi',
        durationSeconds,
        offeringType,
      })
    : undefined;
  const isNotSold = isComplete && offerings !== undefined && !offering;

  return {
    offering,
    errors: {
      product: form.product ? null : 'Choose an engine.',
      instanceClass: instanceClass ? null : 'Choose an instance class.',
      deployment: deployment ? null : 'Choose a deployment option.',
      durationSeconds: durationSeconds ? null : 'Choose a purchase term.',
      offeringType: offeringType ? (isNotSold ? NO_OFFERING : null) : 'Choose an offering type.',
      count: countError(form.count),
      reservedInstanceId: reservedInstanceIdError(form.reservedInstanceId),
    },
  };
}

export function toPurchaseInput(
  { count, reservedInstanceId }: PurchaseForm,
  { offeringId }: ReservedOffering,
): PurchaseReservedInstanceInput {
  return {
    offeringId,
    ...(reservedInstanceId && { reservedInstanceId }),
    instanceCount: parseWholeNumber(count) ?? 1,
  };
}
