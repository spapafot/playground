import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { bedrockKeys } from '../bedrock-queries';
import { ServiceRoleField } from '../components/ServiceRoleField';
import {
  resolveServiceRoleArn,
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../components/service-role';
import { DataSourceFields } from './DataSourceFields';
import {
  defaultDataSourceName,
  defaultKnowledgeBaseName,
  knowledgeBaseNameConstraint,
  ROLE_NAME_PREFIX,
  validateDescription,
  validateResourceName,
  validateS3Uri,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useCreateKnowledgeBase } from './knowledge-bases-queries';
import { asApiError } from './submit-error';

interface FormValues {
  name: string;
  description: string;
  role: ServiceRoleChoice;
  tags: TagDraft[];
  /** Null while the data source name follows the KB name, as in the console. */
  dataSourceName: string | null;
  s3Uri: string;
}

function createDefaultValues(roleName: string): FormValues {
  return {
    name: defaultKnowledgeBaseName(),
    description: '',
    role: { mode: 'new', roleName },
    tags: [],
    dataSourceName: null,
    s3Uri: '',
  };
}

/** Create Managed Knowledge Base (KB), from 26-create-managed-knowledge-base.html. */
export function CreateManagedKnowledgeBasePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKnowledgeBase = useCreateKnowledgeBase();
  const createDataSource = useCreateDataSource();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<FormValues>(() => createDefaultValues(defaultRoleName));
  const [isAdditionalExpanded, setIsAdditionalExpanded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const dataSourceName = values.dataSourceName ?? defaultDataSourceName(values.name);
  const errors = {
    name: validateResourceName(values.name),
    description: validateDescription(values.description),
    role: serviceRoleError(values.role),
    tags: validateTags(values.tags),
    dataSourceName: validateResourceName(dataSourceName),
    s3Uri: validateS3Uri(values.s3Uri),
  };
  const hasAdditionalErrors =
    errors.description !== null || errors.role !== null || errors.tags.some(Boolean);
  const hasErrors =
    hasAdditionalErrors ||
    errors.name !== null ||
    errors.dataSourceName !== null ||
    errors.s3Uri !== null;
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<FormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function createAll(): Promise<void> {
    const roleArn = await resolveServiceRoleArn(values.role);
    if (values.role.mode === 'new') {
      // A second submit after a later failure reuses the role instead of creating it again
      change({ role: { mode: 'existing', roleArn } });
      void queryClient.invalidateQueries({ queryKey: bedrockKeys.serviceRoles });
    }
    const knowledgeBase = await createKnowledgeBase.mutateAsync({
      name: values.name,
      description: values.description || undefined,
      roleArn,
      tags: values.tags.length > 0 ? toTagMap(values.tags) : undefined,
    });
    try {
      await createDataSource.mutateAsync({
        knowledgeBaseId: knowledgeBase.id,
        input: { name: dataSourceName, s3Uri: values.s3Uri },
      });
    } catch (error) {
      reportError(asApiError(error), 'Failed to create the data source');
    }
    notify({ type: 'success', content: `Knowledge Base ${knowledgeBase.name} created.` });
    navigate(knowledgeBasesPaths.knowledgeBase(knowledgeBase.id));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors) {
      if (hasAdditionalErrors) setIsAdditionalExpanded(true);
      return;
    }
    setIsSubmitting(true);
    createAll()
      .catch((error: unknown) => reportError(asApiError(error), 'Failed to create Knowledge Base'))
      .finally(() => setIsSubmitting(false));
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create Managed Knowledge Base (KB)</Header>}
        actions={
          <FormActions
            submitLabel="Create Knowledge Base"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(knowledgeBasesPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={<Header variant="h2">KB details</Header>}
            footer={
              <ExpandableSection
                variant="footer"
                headerText="Additional configurations"
                expanded={isAdditionalExpanded}
                onChange={({ detail }) => setIsAdditionalExpanded(detail.expanded)}
              >
                <SpaceBetween size="l">
                  <FormField
                    label={
                      <>
                        KB description - <i>optional</i>
                      </>
                    }
                    constraintText="The description can have up to 200 characters."
                    errorText={shown?.description}
                  >
                    <Textarea
                      value={values.description}
                      ariaLabel="KB description"
                      placeholder="Enter description"
                      onChange={({ detail }) => change({ description: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="IAM permissions"
                    description="Choose the service role Amazon Bedrock assumes to read your data sources."
                  >
                    <ServiceRoleField
                      value={values.role}
                      onChange={(role) => change({ role })}
                      defaultRoleName={defaultRoleName}
                      errorText={shown?.role}
                    />
                  </FormField>
                  <FormField
                    label={
                      <>
                        Tags - <i>optional</i>
                      </>
                    }
                  >
                    <TagsEditor
                      tags={values.tags}
                      keyErrors={shown?.tags ?? []}
                      onChange={(tags) => change({ tags })}
                    />
                  </FormField>
                </SpaceBetween>
              </ExpandableSection>
            }
          >
            <FormField
              label="KB name"
              constraintText={knowledgeBaseNameConstraint(values.name)}
              errorText={shown?.name}
            >
              <Input
                value={values.name}
                placeholder="Enter name"
                invalid={Boolean(shown?.name)}
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
          </Container>
          <DataSourceFields
            name={dataSourceName}
            onNameChange={(name) => change({ dataSourceName: name })}
            s3Uri={values.s3Uri}
            onS3UriChange={(s3Uri) => change({ s3Uri })}
            nameError={shown?.dataSourceName ?? null}
            s3UriError={shown?.s3Uri ?? null}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
