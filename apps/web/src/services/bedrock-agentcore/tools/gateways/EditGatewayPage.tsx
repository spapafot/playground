import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { suggestRoleName } from '../../components/service-role';
import { useReportUpdateFailure } from '../../components/update-failure';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { toolsKeys, useGateway, useUpdateGateway } from '../tools-queries';
import type { Gateway } from '../tools-types';
import {
  describeGateway,
  gatewayChanges,
  gatewayFormValues,
  reapplyGatewayEdits,
  toGatewaySettings,
  validateGatewayChanges,
} from './gateway-form';
import { GatewayFormFields } from './GatewayFormFields';

const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreGatewayRole';

/** Sends only what the user changed: a gateway can hold settings that this form does not have. */
function EditGatewayForm({ gateway }: { gateway: Gateway }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportFailure = useReportUpdateFailure(`gateway ${gateway.name}`);
  const updateGateway = useUpdateGateway(gateway.id);
  const {
    state: opened,
    opened: openedValues,
    firstOpened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(toolsKeys.gateway(gateway.id), gateway, gatewayFormValues, {
    reapply: reapplyGatewayEdits,
    describe: describeGateway,
  });
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateGatewayChanges(values, firstOpened, openedValues);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const changes = gatewayChanges(opened, values);
    if (Object.keys(changes).length === 0) {
      navigate(toolsPaths.gateway(gateway.id));
      return;
    }
    updateGateway.mutate(
      { ...toGatewaySettings(opened, changes), role: changes.role },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Gateway ${updated.name} updated.` });
          navigate(toolsPaths.gateway(updated.id));
        },
        onError: (error) => reportFailure(error, reloadAfter(error)),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit gateway</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateGateway.isPending}
            onCancel={() => navigate(toolsPaths.gateway(gateway.id))}
          />
        }
      >
        <SpaceBetween size="l">
          <GatewayFormFields
            values={values}
            onChange={change}
            errors={hasSubmitted ? errors : null}
            defaultRoleName={defaultRoleName}
            storedGateway={opened}
          />
          {hasChanged && <ChangedFieldsAlert setting="The gateway" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditGatewayPage() {
  const { gatewayId = '' } = useParams();
  const query = useGateway(gatewayId);
  const { error, refetch } = query;
  const gateway = freshData(query);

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
  if (!gateway) return <LoadingState text="Loading gateway" />;
  return <EditGatewayForm gateway={gateway} />;
}
