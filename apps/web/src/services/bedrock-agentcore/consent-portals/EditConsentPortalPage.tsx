import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { suggestRoleName } from '../components/service-role';
import { storedValues } from '../components/stored-values';
import { useReportUpdateFailure } from '../components/update-failure';
import {
  consentPortalChanges,
  consentPortalValues,
  describeConsentPortal,
  hasConsentPortalErrors,
  PORTAL_LIMITATION,
  reapplyPortalEdits,
  ROLE_NAME_PREFIX,
  validateConsentPortalChanges,
} from './consent-portal-form';
import { ConsentPortalFormFields } from './ConsentPortalFormFields';
import { ConsentPortalNotFound } from './ConsentPortalNotFound';
import { consentPortalPaths } from './consent-portals-paths';
import {
  consentPortalKey,
  useConsentPortal,
  useUpdateConsentPortal,
} from './consent-portals-queries';
import type { ConsentPortal } from './consent-portals-types';

function EditConsentPortalForm({ portal }: { portal: ConsentPortal }) {
  const { id, name } = portal;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportFailure = useReportUpdateFailure(`consent portal ${name}`);
  const updatePortal = useUpdateConsentPortal(id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    opened: openedValues,
    firstOpened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(consentPortalKey(id), portal, consentPortalValues, {
    reapply: reapplyPortalEdits,
    describe: describeConsentPortal,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateConsentPortalChanges(values, storedValues(firstOpened, openedValues));
  const detailsPath = consentPortalPaths.portal(id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasConsentPortalErrors(errors)) return;
    const changes = consentPortalChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updatePortal.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Consent portal ${name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => reportFailure(error, reloadAfter(error)),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={PORTAL_LIMITATION}>
            Edit {name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updatePortal.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <ConsentPortalFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            defaultRoleName={defaultRoleName}
            isEdit
          />
          {hasChanged && <ChangedFieldsAlert setting="The consent portal" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditConsentPortalPage() {
  const { portalId = '' } = useParams();
  const query = useConsentPortal(portalId);
  const { error, refetch } = query;
  const portal = freshData(query);

  if (isNotFound(error)) return <ConsentPortalNotFound id={portalId} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="consent portal"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!portal) return <LoadingState text="Loading consent portal" />;
  return <EditConsentPortalForm portal={portal} />;
}
