import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { MAX_TAG_COUNT, toTagMap } from '../../../../utils/tags';
import { safeguardsPaths } from '../safeguards-paths';
import { useCreatePolicy, useStartBuildWorkflow } from '../safeguards-queries';
import type { Policy, PolicyDefinitionInput, PolicyDocument } from '../safeguards-types';
import { DocumentSourceFields, fileUploadStrings } from './DocumentSourceFields';
import {
  defaultCreatePolicyValues,
  hasCreatePolicyErrors,
  parsePolicyDefinition,
  readDocument,
  validateCreatePolicy,
  type CreatePolicyFormValues,
  type PolicySourceType,
} from './policy-form';

const DEFINITION_UPLOAD_STRINGS = fileUploadStrings('Choose JSON file');

const SOURCE_TYPE_ITEMS = [
  {
    value: 'document',
    label: 'New policy from a text document',
    description:
      'Create a new policy based on extracted rules from a document in natural language. Document can be PDF or Text',
  },
  {
    value: 'import',
    label: 'Import from existing policy',
    description: 'Upload a JSON file that contains existing policy definitions',
  },
];

type PreparedSource =
  | { kind: 'document'; document: PolicyDocument }
  | { kind: 'import'; definition: PolicyDefinitionInput };

function tagsInfo(remaining: number): string {
  return remaining === MAX_TAG_COUNT
    ? `You can add up to ${MAX_TAG_COUNT} tags.`
    : `You can add up to ${remaining} more tags.`;
}

/** "Create policy", from 28-create-automated-reasoning-policy.html. */
export function CreatePolicyPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createPolicy = useCreatePolicy();
  const startBuild = useStartBuildWorkflow();
  const [values, setValues] = useState<CreatePolicyFormValues>(defaultCreatePolicyValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [isReading, setIsReading] = useState(false);
  const errors = hasSubmitted ? validateCreatePolicy(values) : { document: {}, tags: [] };
  const tagKeyErrors = Object.fromEntries(errors.tags.map((error, index) => [index, error]));

  function change(update: Partial<CreatePolicyFormValues>): void {
    setFileError(undefined);
    setValues((current) => ({ ...current, ...update }));
  }

  async function prepareSource(): Promise<PreparedSource | null> {
    setIsReading(true);
    try {
      if (values.sourceType === 'import' && values.definitionFile) {
        return {
          kind: 'import',
          definition: parsePolicyDefinition(await values.definitionFile.text()),
        };
      }
      return { kind: 'document', document: await readDocument(values.document) };
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'The file could not be read.');
      return null;
    } finally {
      setIsReading(false);
    }
  }

  function startDocumentBuild(policy: Policy, document: PolicyDocument): void {
    startBuild.mutate(
      { policyId: policy.id, document },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Policy ${policy.name} created. The build of ${document.name} has started.`,
          }),
        onError: (error) => reportError(error, 'Failed to start the policy build'),
        onSettled: () => navigate(safeguardsPaths.policy(policy.id)),
      },
    );
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCreatePolicyErrors(validateCreatePolicy(values))) return;
    const source = await prepareSource();
    if (!source) return;
    const tags = toTagMap(values.tags);
    createPolicy.mutate(
      {
        name: values.name.trim(),
        description: values.description.trim() || undefined,
        policyDefinition: source.kind === 'import' ? source.definition : undefined,
        tags: Object.keys(tags).length > 0 ? tags : undefined,
      },
      {
        onSuccess: (policy) => {
          if (source.kind === 'document') {
            startDocumentBuild(policy, source.document);
            return;
          }
          notify({ type: 'success', content: `Policy ${policy.name} created.` });
          navigate(safeguardsPaths.policy(policy.id));
        },
        onError: (error) => reportError(error, 'Failed to create policy'),
      },
    );
  }

  const isSubmitting = isReading || createPolicy.isPending || startBuild.isPending;
  const documentErrors =
    values.sourceType === 'document' && fileError
      ? { ...errors.document, file: values.document.inputType === 'file' ? fileError : undefined }
      : errors.document;

  return (
    <form onSubmit={(event) => void submit(event)}>
      <Form
        header={
          <Header
            variant="h1"
            description="Create a new policy by providing your own PDF or Text document. Bedrock service will process the document and extract the logic into variables and rules."
          >
            Create policy
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create policy"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(safeguardsPaths.policies)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Policy details</Header>}>
            <SpaceBetween size="l">
              <FormField
                stretch
                label="Name"
                constraintText="Valid characters are a-z, A-Z, 0-9, _ (underscore), - (hyphen) and space. The name can have up to 256 characters."
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  placeholder="My policy"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                stretch
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 1024 characters."
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  placeholder="For HR professionals about US Tax code."
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Add source content from which Automated Reasoning will generate your policy."
              >
                Source
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Source type">
                <Tiles
                  value={values.sourceType}
                  items={SOURCE_TYPE_ITEMS}
                  onChange={({ detail }) =>
                    change({ sourceType: detail.value as PolicySourceType })
                  }
                />
              </FormField>
              {values.sourceType === 'document' ? (
                <DocumentSourceFields
                  values={values.document}
                  errors={documentErrors}
                  onChange={(update) => change({ document: { ...values.document, ...update } })}
                />
              ) : (
                <FormField
                  label="Policy definition file"
                  description="A JSON file with the policy's types, variables and rules, as an exported policy version holds them."
                  errorText={errors.definitionFile ?? fileError}
                >
                  <FileUpload
                    value={values.definitionFile ? [values.definitionFile] : []}
                    accept=".json,application/json"
                    showFileSize
                    i18nStrings={DEFINITION_UPLOAD_STRINGS}
                    onChange={({ detail }) => change({ definitionFile: detail.value[0] ?? null })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Advanced settings</Header>}>
            <SpaceBetween size="l">
              <Box>
                Automated Reasoning checks uses cross-region inference profiles. Requests from the
                US are processed in our US regions and requests from the EU are processed in our EU
                regions.
              </Box>
              <FormField
                label={
                  <>
                    Tags - <i>optional</i>
                  </>
                }
              >
                <TagsEditor
                  tags={values.tags}
                  keyErrors={tagKeyErrors}
                  additionalInfo={tagsInfo}
                  onChange={(tags) => change({ tags })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
