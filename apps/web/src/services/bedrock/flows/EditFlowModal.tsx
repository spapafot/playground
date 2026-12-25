import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import {
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../../../components/service-role';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { useJobForm } from '../components/use-job-form';
import { ROLE_NAME_PREFIX, validateFlowDescription, validateFlowName } from './flow-form';
import { flowApi } from './flow-api';
import { useUpdateFlow } from './flow-queries';
import type { Flow } from './flow-types';
import { FlowNameFields } from './FlowNameFields';

interface EditFlowModalProps {
  flow: Flow;
  onDismiss: () => void;
}

/** "Edit" of the Flow details section, built without a capture. Mount it only while it is open. */
export function EditFlowModal({ flow, onDismiss }: EditFlowModalProps) {
  const { notify } = useNotifications();
  // A refetch while the dialog is open must not count as what the user saw
  const [opened] = useState({
    name: flow.name,
    description: flow.description ?? '',
    roleArn: flow.roleArn,
  });
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const form = useJobForm({
    initialValues: () => ({
      name: opened.name,
      description: opened.description,
      serviceRole: { mode: 'existing', roleArn: opened.roleArn } as ServiceRoleChoice,
    }),
    // A stored value that the form would refuse must not block the other changes
    validate: ({ name, description, serviceRole }) => ({
      name: name === opened.name ? undefined : validateFlowName(name),
      description:
        description === opened.description ? undefined : validateFlowDescription(description),
      serviceRole: serviceRoleError(serviceRole),
    }),
    toInput: ({ name, description }, roleArn) =>
      changedFields(opened, { name, description, roleArn }),
    createJob: useUpdateFlow(flow.id),
    // A flow that was saved but could not be prepared answers an error too
    isRoleInUse: async (roleArn) => (await flowApi.get(flow.id)).roleArn === roleArn,
    onCreated: ({ name }) => {
      notify({ type: 'success', content: `Flow ${name} updated.` });
      onDismiss();
    },
  });
  const { name, description, serviceRole } = form.values;

  function save(): void {
    const isUnchanged =
      name === opened.name &&
      description === opened.description &&
      serviceRole.mode === 'existing' &&
      serviceRole.roleArn === opened.roleArn;
    if (isUnchanged) onDismiss();
    else form.create();
  }

  return (
    <FormModal
      header="Edit flow"
      size="large"
      saving={form.isSubmitting}
      error={
        form.errorText
          ? { type: 'error', header: 'Failed to update flow', content: form.errorText }
          : undefined
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FlowNameFields values={form.values} errors={form.errors} onChange={form.change} />
        <ServiceRoleField
          value={serviceRole}
          defaultRoleName={defaultRoleName}
          errorText={form.errors?.serviceRole}
          onChange={(value) => form.change({ serviceRole: value })}
        />
      </SpaceBetween>
    </FormModal>
  );
}
