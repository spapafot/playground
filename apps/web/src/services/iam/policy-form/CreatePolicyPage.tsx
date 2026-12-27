import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useFormFlash } from '../../../shell/use-form-flash';
import { PolicySummaryView } from '../policy-visual/PolicySummaryView';
import { iamPaths } from '../iam-paths';
import { useCreatePolicy } from '../iam-queries';
import { toKeyErrors, validateIamTags } from '../iam-tags';
import {
  buildCreatePolicyInput,
  createDefaultValues,
  type EditorMode,
  isStepValid,
  POLICY_WIZARD_I18N,
  type PolicyFormValues,
  STEP_INDEX,
  validateDocument,
  validatePolicyDetails,
} from './policy-form-model';
import { PolicyEditorContainer } from './PolicyEditorContainer';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const NAME_CONSTRAINT = "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters.";
const DESCRIPTION_CONSTRAINT =
  "Maximum 1,000 characters. Use alphanumeric and '+=,.@-_' characters.";
const TAGS_DESCRIPTION =
  'Tags are key-value pairs that you can add to AWS resources to help identify, organize, or ' +
  'search for resources.';

/** An API rejection, shown on its field until the value changes. */
interface Rejection {
  value: string;
  message: string;
}

export function CreatePolicyPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('iam-create-policy');
  const createPolicy = useCreatePolicy();
  const [values, setValues] = useState(createDefaultValues);
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.permissions);
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  const [rejectedName, setRejectedName] = useState<Rejection | null>(null);
  const [rejectedDocument, setRejectedDocument] = useState<Rejection | null>(null);

  function change(changes: Partial<PolicyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > activeStepIndex) {
      setValidatedSteps((current) => new Set([...current, activeStepIndex]));
      if (!isStepValid(activeStepIndex, values)) return;
    }
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    setValidatedSteps((current) => new Set([...current, STEP_INDEX.review]));
    if (!isStepValid(STEP_INDEX.permissions, values)) {
      setActiveStepIndex(STEP_INDEX.permissions);
      return;
    }
    if (!isStepValid(STEP_INDEX.review, values)) return;
    const input = buildCreatePolicyInput(values);
    createPolicy.mutate(input, {
      onSuccess: (policy) => {
        flash.reportSuccess(`Policy ${input.policyName} created.`);
        navigate(iamPaths.policy(policy.arn));
      },
      onError: (error) => {
        flash.reportFailure(error, 'Failed to create policy');
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ value: input.policyName, message: error.message });
          return;
        }
        if (
          error.status === HTTP_BAD_REQUEST &&
          error.code === 'MalformedPolicyDocumentException'
        ) {
          setRejectedDocument({ value: input.document, message: error.message });
          setActiveStepIndex(STEP_INDEX.permissions);
        }
      },
    });
  }

  const documentError =
    rejectedDocument?.value === values.document
      ? rejectedDocument.message
      : validatedSteps.has(STEP_INDEX.permissions)
        ? validateDocument(values.document, editorMode, values.draft)
        : undefined;
  const detailErrors = validatedSteps.has(STEP_INDEX.review) ? validatePolicyDetails(values) : {};
  const nameError =
    rejectedName?.value === values.policyName.trim()
      ? rejectedName.message
      : detailErrors.policyName;

  const steps: WizardProps.Step[] = [
    {
      title: 'Specify permissions',
      info: <InfoLink topic="Specify permissions" />,
      description:
        'Add permissions by selecting services, actions, resources, and conditions. Build permission statements using the JSON editor.',
      content: (
        <PolicyEditorContainer
          document={values.document}
          draft={values.draft}
          errorText={documentError}
          mode={editorMode}
          onModeChange={setEditorMode}
          onChange={(document, draft) => change({ document, draft })}
        />
      ),
    },
    {
      title: 'Review and create',
      info: <InfoLink topic="Review and create" />,
      description: 'Review the permissions, specify details, and tags.',
      content: (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Policy details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Policy name"
                description="Enter a meaningful name to identify this policy."
                constraintText={NAME_CONSTRAINT}
                errorText={nameError}
              >
                <Input
                  value={values.policyName}
                  placeholder="Enter a policy name"
                  ariaLabel="Policy name"
                  onChange={({ detail }) => change({ policyName: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                description="Add a short explanation for this policy."
                constraintText={DESCRIPTION_CONSTRAINT}
                errorText={detailErrors.description}
                stretch
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Permissions defined in this policy" />}
                actions={
                  <Button onClick={() => setActiveStepIndex(STEP_INDEX.permissions)}>Edit</Button>
                }
              >
                Permissions defined in this policy
              </Header>
            }
          >
            <PolicySummaryView document={values.document} />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Add tags" />}
                description={TAGS_DESCRIPTION}
              >
                Add tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={values.tags}
              keyErrors={
                validatedSteps.has(STEP_INDEX.review)
                  ? toKeyErrors(validateIamTags(values.tags))
                  : {}
              }
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      ),
    },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={POLICY_WIZARD_I18N}
      submitButtonText="Create policy"
      isLoadingNextStep={createPolicy.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(iamPaths.policies)}
      onSubmit={submit}
    />
  );
}
