import { useReportError } from '../../../shell/notifications';
import { useEnsureDeliveryLoggingRoles } from '../sns-queries';
import type { TopicFormValues } from '../topic-form/topic-form-model';
import { needsNewLoggingRoles, withLoggingRoles } from './delivery-logging-model';

/**
 * "Create new service role" makes the roles when the form is submitted. Call `prepare` with the
 * submitted values: it passes them on with the role ARNs filled in, or reports why it could not.
 */
export function useDeliveryLoggingRoles() {
  const reportError = useReportError();
  const ensureRoles = useEnsureDeliveryLoggingRoles();

  function prepare(values: TopicFormValues, onReady: (values: TopicFormValues) => void): void {
    if (!needsNewLoggingRoles(values.deliveryLogging, values.type)) {
      onReady(values);
      return;
    }
    ensureRoles.mutate(undefined, {
      onSuccess: (roles) =>
        onReady({ ...values, deliveryLogging: withLoggingRoles(values.deliveryLogging, roles) }),
      onError: (error) => reportError(error, 'Failed to create the delivery status logging roles'),
    });
  }

  return { prepare, isPending: ensureRoles.isPending };
}
