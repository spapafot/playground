import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags } from '../../../utils/tags';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { ecrPaths } from '../ecr-paths';
import { PrefixChoiceField } from '../registry/PrefixChoiceField';
import { EncryptionSection } from '../repositories/EncryptionSection';
import { TagMutabilitySection } from '../repositories/TagMutabilitySection';
import { useLoadedState } from '../../../api/use-loaded-state';
import {
  templateKey,
  useSaveCreationTemplate,
  type CreationTemplate,
  type TemplateUse,
} from './creation-templates-queries';
import {
  formatTemplatePrefix,
  isTemplateFormValid,
  MAX_DESCRIPTION_LENGTH,
  TEMPLATE_USES,
  toTemplateFormValues,
  toTemplateInput,
  validateTemplateForm,
  type TemplateFormValues,
} from './template-form-model';

const HTTP_CONFLICT = 409;
const POLICY_EDITOR_HEIGHT_PX = 160;

interface PolicySectionProps {
  title: string;
  description: string;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}

function PolicySection({ title, description, value, error, onChange }: PolicySectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          {title} - optional
        </Header>
      }
    >
      <JsonEditor
        value={value}
        ariaLabel={title}
        height={POLICY_EDITOR_HEIGHT_PX}
        errorText={error ?? undefined}
        onChange={onChange}
      />
    </Container>
  );
}

interface CreationTemplateFormProps {
  /** The template to edit, or null for a new one. */
  template: CreationTemplate | null;
}

/** Create or edit a repository creation template, built without a capture. */
export function CreationTemplateForm({ template }: CreationTemplateFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isNew = template === null;
  const saveTemplate = useSaveCreationTemplate();
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState<CreationTemplate | null>(templateKey(template?.prefix ?? ''), template);
  const [values, setValues] = useState(() => toTemplateFormValues(template));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [takenPrefix, setTakenPrefix] = useState<string | null>(null);
  const errors = hasSubmitted ? validateTemplateForm(values) : null;
  const { prefix, input } = toTemplateInput(values);
  const takenError = prefix === takenPrefix ? 'A template with this prefix already exists.' : null;

  function change(changes: Partial<TemplateFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function toggleUse(use: TemplateUse, isChosen: boolean): void {
    change({
      appliedFor: isChosen
        ? [...values.appliedFor, use]
        : values.appliedFor.filter((candidate) => candidate !== use),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (!isTemplateFormValid(values)) return;
    saveTemplate.mutate(
      { prefix, input, loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully ${isNew ? 'created' : 'updated'} creation template ${prefix}.`,
          });
          navigate(ecrPaths.creationTemplates);
        },
        onError: (error) => {
          if (reloadAfter(error)) return;
          // "Any prefix" has no field that could show it
          if (isNew && error.status === HTTP_CONFLICT && !values.prefix.isRoot) {
            setTakenPrefix(prefix);
            focusInvalidField(form);
          } else reportError(error, `Failed to ${isNew ? 'create' : 'update'} creation template`);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">
            {isNew ? 'Create repository creation template' : 'Edit repository creation template'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isNew ? 'Create template' : 'Save'}
            isSubmitting={saveTemplate.isPending}
            onCancel={() => navigate(ecrPaths.creationTemplates)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Template details</Header>}>
            <SpaceBetween size="l">
              {isNew ? (
                <PrefixChoiceField
                  label="Repositories"
                  description="The template applies to the repositories whose name starts with this prefix."
                  specificLabel="A specific prefix"
                  rootLabel="Any prefix in your ECR registry"
                  rootDescription="The template applies where no template with a prefix does."
                  prefixLabel="Prefix"
                  prefixConstraint="Up to 256 characters: lowercase letters, numbers and ._-/ between them."
                  placeholder="prod"
                  value={values.prefix}
                  error={takenError ?? errors?.prefix ?? null}
                  onChange={(prefixChoice) => change({ prefix: prefixChoice })}
                />
              ) : (
                <KeyValuePairs
                  items={[{ label: 'Prefix', value: formatTemplatePrefix(template.prefix) }]}
                />
              )}
              <FormField
                label="Description - optional"
                constraintText={`Up to ${MAX_DESCRIPTION_LENGTH} characters.`}
                errorText={errors?.description ?? undefined}
              >
                <Input
                  value={values.description}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Applied for"
                description="What makes ECR create a repository with this template."
                errorText={errors?.appliedFor ?? undefined}
              >
                <SpaceBetween size="xs">
                  {TEMPLATE_USES.map(({ id, label, description }) => (
                    <Checkbox
                      key={id}
                      checked={values.appliedFor.includes(id)}
                      description={description}
                      onChange={({ detail }) => toggleUse(id, detail.checked)}
                    >
                      {label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <TagMutabilitySection
            values={values}
            submitError={errors?.exclusionDraft ?? null}
            onChange={change}
          />
          <EncryptionSection
            values={values}
            keyError={errors?.kmsKey ?? null}
            onChange={change}
            // ECR refuses dual-layer encryption for new templates; one that has it keeps the choice
            offersDualLayer={template?.encryptionType === 'KMS_DSSE'}
          />
          <PolicySection
            title="Repository policy"
            description="Who can push and pull images in the repositories. Leave it empty for no policy."
            value={values.repositoryPolicy}
            error={errors?.repositoryPolicy ?? null}
            onChange={(repositoryPolicy) => change({ repositoryPolicy })}
          />
          <PolicySection
            title="Lifecycle policy"
            description="When the images in the repositories expire. Leave it empty for no policy."
            value={values.lifecyclePolicy}
            error={errors?.lifecyclePolicy ?? null}
            onChange={(lifecyclePolicy) => change({ lifecyclePolicy })}
          />
          <Container
            header={
              <Header variant="h2" description="The repositories get these tags.">
                Repository tags - optional
              </Header>
            }
          >
            <TagsEditor
              tags={values.tags}
              keyErrors={hasSubmitted ? validateTags(values.tags) : []}
              empty="No tags."
              onChange={(tags) => change({ tags })}
            />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The creation template">
              Saving again replaces the settings that are stored now. Reload the page to see them
              instead.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
