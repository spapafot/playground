import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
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
import { toTagMap } from '../../../../utils/tags';
import { toKmsKeyArn } from '../../components/kms-key-draft';
import { safeguardsPaths } from '../safeguards-paths';
import type { PolicyDefinitionInput, StartBuildInput } from '../safeguards-types';
import { DocumentSourceFields } from './DocumentSourceFields';
import { ImportSourceFields } from './ImportSourceFields';
import {
  defaultCreatePolicyValues,
  hasAdvancedErrors,
  hasCreatePolicyErrors,
  NO_POLICY_ERRORS,
  parsePolicyDefinition,
  readDocument,
  usesDocument,
  validateCreatePolicy,
  type CreatePolicyFormValues,
  type PolicySourceType,
} from './policy-form';
import { PolicyAdvancedSettings } from './PolicyAdvancedSettings';
import { useCreatePolicyWithBuild } from './use-create-policy-with-build';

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

interface PreparedSource {
  definition?: PolicyDefinitionInput;
  build: StartBuildInput;
}

/** Which of the chosen files could not be read, and why. */
type FileErrors = Partial<Record<'definition' | 'document', string>>;

function readFailure(error: unknown): string {
  return error instanceof Error ? error.message : 'The file could not be read.';
}

/** "Create policy", from the saved console pages. */
export function CreatePolicyPage() {
  const navigate = useNavigate();
  const createPolicy = useCreatePolicyWithBuild();
  const [values, setValues] = useState<CreatePolicyFormValues>(defaultCreatePolicyValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [fileErrors, setFileErrors] = useState<FileErrors>({});
  const [isReading, setIsReading] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const errors = hasSubmitted ? validateCreatePolicy(values) : NO_POLICY_ERRORS;
  const documentErrors = {
    ...errors.document,
    file: errors.document.file ?? fileErrors.document,
  };

  function change(update: Partial<CreatePolicyFormValues>): void {
    setFileErrors({});
    setValues((current) => ({ ...current, ...update }));
  }

  async function prepareSource(): Promise<PreparedSource | null> {
    const source: PreparedSource = { build: { type: 'IMPORT_POLICY' } };
    if (values.sourceType === 'import' && values.definitionFile) {
      try {
        source.definition = parsePolicyDefinition(await values.definitionFile.text());
      } catch (error) {
        setFileErrors({ definition: readFailure(error) });
        return null;
      }
    }
    if (usesDocument(values)) {
      try {
        source.build = { type: 'INGEST_CONTENT', document: await readDocument(values.document) };
      } catch (error) {
        setFileErrors({ document: readFailure(error) });
        return null;
      }
    }
    return source;
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    const found = validateCreatePolicy(values);
    if (hasAdvancedErrors(found)) setIsAdvancedOpen(true);
    if (hasCreatePolicyErrors(found)) return;
    setIsReading(true);
    const source = await prepareSource().finally(() => setIsReading(false));
    if (!source) return;
    const tags = toTagMap(values.tags);
    try {
      await createPolicy.create(
        {
          name: values.name.trim(),
          description: values.description.trim() || undefined,
          policyDefinition: source.definition,
          kmsKeyArn: toKmsKeyArn(values.kmsKey),
          tags: Object.keys(tags).length > 0 ? tags : undefined,
        },
        source.build,
      );
    } catch {
      // The form shows the error of the mutation
    }
  }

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
        errorText={createPolicy.error?.message}
        actions={
          <FormActions
            submitLabel="Create policy"
            isSubmitting={isReading || createPolicy.isPending}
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
                <ImportSourceFields
                  values={values}
                  errors={{
                    definitionFile: errors.definitionFile ?? fileErrors.definition,
                    document: documentErrors,
                  }}
                  onChange={change}
                />
              )}
              <Alert type="info">
                The emulator reads no document and extracts no rules from one. A policy has only the
                rules of an imported definition.
              </Alert>
            </SpaceBetween>
          </Container>
          <PolicyAdvancedSettings
            expanded={isAdvancedOpen}
            onExpandedChange={setIsAdvancedOpen}
            tags={values.tags}
            tagErrors={errors.tags}
            onTagsChange={(tags) => change({ tags })}
            kmsKey={values.kmsKey}
            kmsKeyError={errors.kmsKey}
            onKmsKeyChange={(kmsKey) => change({ kmsKey })}
          />
          <Alert type="info">
            Automated Reasoning checks uses cross-region inference profiles. Requests from the US
            are processed in our US regions and requests from the EU are processed in our EU
            regions.
          </Alert>
        </SpaceBetween>
      </Form>
    </form>
  );
}
