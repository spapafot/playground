import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { UNCHANGED, type Unchanged } from '../components/changed-values';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { endpointPaths } from '../vpc-paths';
import { type EndpointPage, getPageBlocker } from './endpoint-pages';
import type { EndpointSummary, UpdateEndpointInput } from './endpoints-api';
import { useEndpoint, useUpdateEndpoint } from './endpoints-queries';

interface ManageEndpointPageProps {
  page: EndpointPage;
  /** Mounted once the endpoint is loaded, so it can start from the endpoint's own values. */
  children: (endpoint: EndpointSummary) => ReactNode;
}

/** The "Manage ..." pages of an endpoint: loading, not-found and error states around a form. */
export function ManageEndpointPage({ page, children }: ManageEndpointPageProps) {
  const { endpointId = '' } = useParams();
  const endpoint = useEndpoint(endpointId);
  return (
    <ResourceDetailLayout
      id={endpointId}
      heading={page.title}
      resourceType="endpoint"
      query={endpoint}
      listHref={endpointPaths.list}
      listTitle="Endpoints"
    >
      {(data) => {
        const blocker = getPageBlocker(page, data);
        return blocker ? <Alert type="info">{blocker}</Alert> : children(data);
      }}
    </ResourceDetailLayout>
  );
}

interface ManageEndpointFormProps {
  endpointId: string;
  /** Its details tab opens after the form closes. */
  page: EndpointPage;
  /** In running text and plural, for example "route tables". */
  settingLabel: string;
  /** The change to save, null while the form has errors, or UNCHANGED. */
  toInput: () => UpdateEndpointInput | null | Unchanged;
  children: ReactNode;
}

/** The form of one setting, which saves it and goes back to its tab. */
export function ManageEndpointForm({
  endpointId,
  page,
  settingLabel,
  toInput,
  children,
}: ManageEndpointFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-endpoint-${page.segment}`);
  const update = useUpdateEndpoint(endpointId);
  const close = () => navigate(endpointPaths.details(endpointId, page.tab));

  function submit(event: FormEvent): void {
    event.preventDefault();
    const input = toInput();
    if (input === null || update.isPending) return;
    if (input === UNCHANGED) {
      close();
      return;
    }
    update.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`The ${settingLabel} of endpoint ${endpointId} were updated.`);
        close();
      },
      onError: (error) => flash.reportFailure(error, `Failed to update ${settingLabel}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={close}
          />
        }
      >
        <SpaceBetween size="l">{children}</SpaceBetween>
      </Form>
    </form>
  );
}
