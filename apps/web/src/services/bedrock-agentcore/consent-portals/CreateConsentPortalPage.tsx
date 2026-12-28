import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { suggestRoleName } from '../components/service-role';
import {
  type ConsentPortalFormValues,
  hasConsentPortalErrors,
  newConsentPortalValues,
  PORTAL_LIMITATION,
  ROLE_NAME_PREFIX,
  toCreatePortalInput,
  validateConsentPortal,
} from './consent-portal-form';
import { ConsentPortalFormFields } from './ConsentPortalFormFields';
import { consentPortalPaths } from './consent-portals-paths';
import { useCreateConsentPortal } from './consent-portals-queries';

/** Built without a capture. */
export function CreateConsentPortalPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createPortal = useCreateConsentPortal();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [searchParams] = useSearchParams();
  const [values, setValues] = useState<ConsentPortalFormValues>(() => ({
    ...newConsentPortalValues(defaultRoleName),
    gatewayId: searchParams.get('gateway') ?? '',
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateConsentPortal(values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasConsentPortalErrors(errors)) return;
    createPortal.mutate(toCreatePortalInput(values), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Consent portal ${name} created.` });
        navigate(consentPortalPaths.portal(id));
      },
      onError: (error) => reportError(error, 'Failed to create consent portal'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={PORTAL_LIMITATION}>
            Create consent portal
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create portal"
            isSubmitting={createPortal.isPending}
            onCancel={() => navigate(agentCorePaths.outboundAuth)}
          />
        }
      >
        <ConsentPortalFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
