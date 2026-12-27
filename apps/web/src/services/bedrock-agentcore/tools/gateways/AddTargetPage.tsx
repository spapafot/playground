import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useCreateTarget, useGateway } from '../tools-queries';
import {
  INITIAL_TARGET_VALUES,
  type TargetFormValues,
  toCreateTargetInput,
  validateTargetForm,
} from './target-form';
import { TargetFormFields } from './TargetFormFields';

function AddTargetForm({ gatewayId }: { gatewayId: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTarget = useCreateTarget(gatewayId);
  const [values, setValues] = useState<TargetFormValues>(INITIAL_TARGET_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTargetForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<TargetFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createTarget.mutate(toCreateTargetInput(values), {
      onSuccess: (target) => {
        notify({ type: 'success', content: `Target ${target.name} added.` });
        navigate(toolsPaths.gateway(gatewayId));
      },
      onError: (error) => reportError(error, 'Failed to add target'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add target</Header>}
        actions={
          <FormActions
            submitLabel="Add target"
            isSubmitting={createTarget.isPending}
            onCancel={() => navigate(toolsPaths.gateway(gatewayId))}
          />
        }
      >
        <TargetFormFields values={values} change={change} errors={shownErrors} />
      </Form>
    </form>
  );
}

/** Built without a capture: Lambda, OpenAPI (inline) and MCP server targets. */
export function AddTargetPage() {
  const { gatewayId = '' } = useParams();
  const { data: gateway, error, isPending, refetch } = useGateway(gatewayId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Gateway not found"
        message={`Gateway ${gatewayId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways()}
        backText="Go to Gateways"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="gateway" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !gateway) return <LoadingState text="Loading gateway" />;
  return <AddTargetForm gatewayId={gatewayId} />;
}
