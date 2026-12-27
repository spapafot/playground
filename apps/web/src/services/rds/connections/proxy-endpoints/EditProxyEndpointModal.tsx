import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../../api/fresh-data';
import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { LoadingState } from '../../../../components/LoadingState';
import { useNotifications } from '../../../../shell/notifications';
import { SecurityGroupMultiselect } from '../../../ec2/components/SecurityGroupMultiselect';
import { identifierError } from '../connections-format';
import { useModifyProxyEndpoint, useProxyEndpoint } from '../connections-queries';
import type { ModifyProxyEndpointInput, ProxyEndpoint } from '../connections-types';
import {
  endpointChanges,
  endpointGroupsError,
  openedEndpointValues,
  PROXY_ENDPOINT_NAME_MAX,
} from './proxy-endpoint-form';

const TITLE = 'Edit proxy endpoint';

interface EditProxyEndpointModalProps {
  proxyName: string;
  endpointName: string;
  onDismiss: () => void;
  /** Gets the name that the endpoint has now. */
  onSaved: (endpointName: string) => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditProxyEndpointModal(props: EditProxyEndpointModalProps) {
  const { proxyName, endpointName, onDismiss } = props;
  const endpoint = useProxyEndpoint(proxyName, endpointName);
  const openedWith = freshData(endpoint);
  if (openedWith) return <EditEndpointForm {...props} openedWith={openedWith} />;
  return (
    <FormModal
      header={TITLE}
      saving={false}
      saveDisabled
      error={dialogFailure(endpoint.error, 'Failed to load the proxy endpoint')}
      onSave={onDismiss}
      onDismiss={onDismiss}
    >
      {!endpoint.error && <LoadingState text="Loading proxy endpoint" />}
    </FormModal>
  );
}

interface EditEndpointFormProps extends EditProxyEndpointModalProps {
  openedWith: ProxyEndpoint;
}

function EditEndpointForm({
  proxyName,
  endpointName,
  onDismiss,
  onSaved,
  openedWith,
}: EditEndpointFormProps) {
  const { notify } = useNotifications();
  const modify = useModifyProxyEndpoint(proxyName, endpointName);
  // The endpoint is read again meanwhile, and a group that was added elsewhere is not one to remove
  const [opened] = useState(openedWith);
  const [values, setValues] = useState(() => openedEndpointValues(openedWith));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError =
    values.name === opened.name
      ? null
      : identifierError(values.name, PROXY_ENDPOINT_NAME_MAX, 'proxy endpoint name');
  const groupsError = endpointGroupsError(opened, values.securityGroupIds);

  function save(): void {
    setHasSubmitted(true);
    if (nameError || groupsError) return;
    const changes = endpointChanges(opened, values);
    if (changes) submit(changes);
    else onDismiss();
  }

  function submit(changes: ModifyProxyEndpointInput): void {
    modify.mutate(changes, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully modified proxy endpoint ${values.name}.`,
        });
        onSaved(values.name);
      },
    });
  }

  return (
    <FormModal
      header={TITLE}
      saving={modify.isPending}
      error={dialogFailure(modify.error, 'Failed to modify the proxy endpoint')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Proxy endpoint name"
          errorText={hasSubmitted ? nameError : undefined}
          constraintText="1 to 63 letters, digits or hyphens. The first character must be a letter."
        >
          <Input
            value={values.name}
            onChange={({ detail }) => setValues({ ...values, name: detail.value })}
          />
        </FormField>
        <FormField
          label="VPC security group"
          description="Choose the security groups that allow connections to the endpoint."
          errorText={hasSubmitted ? groupsError : undefined}
        >
          <SecurityGroupMultiselect
            ariaLabel="VPC security group"
            vpcId={opened.vpcId ?? undefined}
            selectedGroupIds={values.securityGroupIds}
            onChange={(securityGroupIds) => setValues({ ...values, securityGroupIds })}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
