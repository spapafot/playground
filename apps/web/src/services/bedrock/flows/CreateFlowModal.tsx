import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormModal } from '../../../components/FormModal';
import {
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../../../components/service-role';
import { useNotifications } from '../../../shell/notifications';
import { DEFAULT_KMS_KEY, toKmsKeyArn, validateKmsKeyDraft } from '../components/kms-key-draft';
import { KmsKeySelection } from '../components/KmsKeySelection';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { useJobForm } from '../components/use-job-form';
import {
  ROLE_NAME_PREFIX,
  suggestFlowName,
  validateFlowDescription,
  validateFlowName,
} from './flow-form';
import { flowPaths } from './flow-paths';
import { useCreateFlow } from './flow-queries';
import { FlowNameFields } from './FlowNameFields';

/** The console's "Create flow" dialog. Mount it only while it is open. */
export function CreateFlowModal({ onDismiss }: { onDismiss: () => void }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createFlow = useCreateFlow();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const form = useJobForm({
    initialValues: () => ({
      name: suggestFlowName(),
      description: '',
      serviceRole: { mode: 'new', roleName: defaultRoleName } as ServiceRoleChoice,
      encryptionKey: DEFAULT_KMS_KEY,
    }),
    validate: ({ name, description, serviceRole, encryptionKey }) => ({
      name: validateFlowName(name),
      description: validateFlowDescription(description),
      serviceRole: serviceRoleError(serviceRole),
      encryptionKey: validateKmsKeyDraft(encryptionKey),
    }),
    toInput: ({ name, description, encryptionKey }, roleArn) => ({
      name,
      description: description.trim() || undefined,
      roleArn,
      kmsKeyArn: toKmsKeyArn(encryptionKey),
    }),
    createJob: createFlow,
    onCreated: (flow) => {
      notify({ type: 'success', content: `Flow ${flow.name} created.` });
      navigate(flowPaths.builder(flow.id));
    },
  });
  const { values, errors, change, errorText } = form;

  return (
    <FormModal
      header="Create flow"
      saveLabel="Create flow"
      size="large"
      saving={form.isSubmitting}
      error={
        errorText
          ? { type: 'error', header: 'Failed to create flow', content: errorText }
          : undefined
      }
      onSave={form.create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FlowNameFields values={values} errors={errors} onChange={change} />
        <ServiceRoleField
          value={values.serviceRole}
          defaultRoleName={defaultRoleName}
          errorText={errors?.serviceRole}
          onChange={(serviceRole) => change({ serviceRole })}
        />
        <ExpandableSection headerText="Additional Configurations">
          <KmsKeySelection
            value={values.encryptionKey}
            errorText={errors?.encryptionKey}
            onChange={(encryptionKey) => change({ encryptionKey })}
          />
        </ExpandableSection>
      </SpaceBetween>
    </FormModal>
  );
}
