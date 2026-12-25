import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { TagsContainer } from '../../components/TagsContainer';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useCreateGateway } from '../tools-queries';
import {
  type GatewayFormValues,
  newGatewayFormValues,
  toAuthorizer,
  validateGatewayForm,
} from './gateway-form';
import { GatewayFormFields } from './GatewayFormFields';

const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreGatewayRole';

/** Built without a capture. Targets are added from the gateway's page once it exists. */
export function CreateGatewayPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGateway = useCreateGateway();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<GatewayFormValues>(() =>
    newGatewayFormValues(defaultRoleName),
  );
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isResolvingRole, setIsResolvingRole] = useState(false);
  const errors = validateGatewayForm(values);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors) || validateTags(tags).some(Boolean)) return;
    let roleArn: string;
    setIsResolvingRole(true);
    try {
      roleArn = await resolveServiceRoleArn(values.role);
      // A retry after a failed create reuses the role instead of creating it again
      const createdRoleArn = roleArn;
      if (values.role.mode === 'new') {
        setValues((current) => ({
          ...current,
          role: { mode: 'existing', roleArn: createdRoleArn },
        }));
      }
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsResolvingRole(false);
    }
    createGateway.mutate(
      {
        name: values.name,
        description: values.description || undefined,
        roleArn,
        authorizer: toAuthorizer(values),
        tags: toTagMap(tags),
      },
      {
        onSuccess: (gateway) => {
          notify({ type: 'success', content: `Gateway ${gateway.name} created.` });
          navigate(toolsPaths.gateway(gateway.id));
        },
        onError: (error) => reportError(error, 'Failed to create gateway'),
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={<Header variant="h1">Create gateway</Header>}
        actions={
          <FormActions
            submitLabel="Create gateway"
            isSubmitting={isResolvingRole || createGateway.isPending}
            onCancel={() => navigate(toolsPaths.gateways())}
          />
        }
      >
        <SpaceBetween size="l">
          <GatewayFormFields
            values={values}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
            defaultRoleName={defaultRoleName}
          />
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
