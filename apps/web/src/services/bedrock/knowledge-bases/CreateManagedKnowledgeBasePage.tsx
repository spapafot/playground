import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import {
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../../../components/service-role';
import { TagsEditor } from '../../../components/TagsEditor';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { validateBedrockTags } from '../components/bedrock-tags';
import { refusedLocationError } from '../components/refused-location';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { DataSourceFields } from './DataSourceFields';
import {
  defaultDataSourceName,
  defaultKnowledgeBaseName,
  descriptionConstraint,
  knowledgeBaseNameConstraint,
  ROLE_NAME_PREFIX,
  validateDescription,
  validateResourceName,
  validateS3Uri,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useKnowledgeBaseCreation } from './use-knowledge-base-creation';

interface FormValues {
  name: string;
  description: string;
  role: ServiceRoleChoice;
  tags: TagDraft[];
  /** Null while the data source name follows the KB name, as in the console. */
  dataSourceName: string | null;
  s3Uri: string;
  dataSourceDescription: string;
}

function createDefaultValues(roleName: string): FormValues {
  return {
    name: defaultKnowledgeBaseName(),
    description: '',
    role: { mode: 'new', roleName },
    tags: [],
    dataSourceName: null,
    s3Uri: '',
    dataSourceDescription: '',
  };
}

/** Create Managed Knowledge Base (KB). The tags are Playground's own. */
export function CreateManagedKnowledgeBasePage() {
  const navigate = useNavigate();
  const creation = useKnowledgeBaseCreation();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<FormValues>(() => createDefaultValues(defaultRoleName));
  const [isAdditionalExpanded, setIsAdditionalExpanded] = useState(false);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const dataSourceName = values.dataSourceName ?? defaultDataSourceName(values.name);
  const errors = {
    name: validateResourceName(values.name),
    description: validateDescription(values.description),
    role: serviceRoleError(values.role),
    tags: validateBedrockTags(values.tags),
    dataSourceName: validateResourceName(dataSourceName),
    s3Uri: validateS3Uri(values.s3Uri),
    dataSourceDescription: validateDescription(values.dataSourceDescription),
  };
  const hasAdditionalErrors =
    errors.description !== null || errors.role !== null || errors.tags.some(Boolean);
  const hasErrors =
    hasAdditionalErrors ||
    errors.name !== null ||
    errors.dataSourceName !== null ||
    errors.s3Uri !== null ||
    errors.dataSourceDescription !== null;
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<FormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors) {
      if (hasAdditionalErrors) setIsAdditionalExpanded(true);
      return;
    }
    creation.create({
      role: values.role,
      toKnowledgeBase: (roleArn) => ({
        type: 'MANAGED',
        name: values.name,
        description: values.description || undefined,
        roleArn,
        tags: values.tags.length > 0 ? toTagMap(values.tags) : undefined,
      }),
      dataSource: {
        type: 'S3',
        name: dataSourceName,
        description: values.dataSourceDescription || undefined,
        s3Uri: values.s3Uri,
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create Managed Knowledge Base (KB)</Header>}
        errorText={creation.errorText}
        actions={
          <FormActions
            submitLabel="Create Knowledge Base"
            isSubmitting={creation.isCreating}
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
                    constraintText={descriptionConstraint(values.description)}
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
                    label="IAM Permissions"
                    description="Select the correct permissions to access other AWS services or perform actions needed for this resource."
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
            description={values.dataSourceDescription}
            onDescriptionChange={(dataSourceDescription) => change({ dataSourceDescription })}
            descriptionError={shown?.dataSourceDescription ?? null}
            nameError={shown?.dataSourceName ?? null}
            s3UriError={
              shown?.s3Uri ?? refusedLocationError(creation.refusedLocation, values.s3Uri) ?? null
            }
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
