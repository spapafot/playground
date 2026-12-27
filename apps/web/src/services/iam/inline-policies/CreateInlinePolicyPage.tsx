import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { InfoLink } from '../../../components/InfoLink';
import { useFormFlash } from '../../../shell/use-form-flash';
import { iamPaths } from '../iam-paths';
import { useCreateInlinePolicy, usePrincipalPolicies } from '../iam-queries';
import type { PrincipalKind } from '../iam-types';
import {
  DEFAULT_POLICY_DOCUMENT,
  type EditorMode,
  POLICY_WIZARD_I18N,
  STEP_INDEX,
  validateDocument,
} from '../policy-form/policy-form-model';
import { PolicyEditorContainer } from '../policy-form/PolicyEditorContainer';
import type { VisualPolicy } from '../policy-visual/policy-visual-model';
import { PolicySummaryView } from '../policy-visual/PolicySummaryView';
import { validateInlinePolicyName } from './inline-policy-model';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const PERMISSIONS_TAB_ID = 'permissions';
const NAME_CONSTRAINT = "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters.";

/** "Add permissions" > "Create inline policy" of a role, user or group (built without a capture). */
function CreateInlinePolicyPage({ kind }: { kind: PrincipalKind }) {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const flash = useFormFlash(`iam-create-inline-policy-${kind}`);
  const policies = usePrincipalPolicies(kind, name);
  const createPolicy = useCreateInlinePolicy(kind, name);
  const [document, setDocument] = useState(DEFAULT_POLICY_DOCUMENT);
  const [draft, setDraft] = useState<VisualPolicy | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [policyName, setPolicyName] = useState('');
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.permissions);
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());
  const [rejectedDocument, setRejectedDocument] = useState<{ value: string; message: string }>();
  const [rejectedName, setRejectedName] = useState<{ value: string; message: string }>();
  const principalPath = iamPaths.principal(kind, name, PERMISSIONS_TAB_ID);
  const takenNames = (policies.data ?? [])
    .filter((policy) => policy.type === 'Customer inline' && policy.viaGroupName === null)
    .map((policy) => policy.policyName);

  const documentError =
    rejectedDocument?.value === document
      ? rejectedDocument.message
      : validatedSteps.has(STEP_INDEX.permissions)
        ? validateDocument(document, editorMode, draft)
        : undefined;
  const nameError =
    rejectedName?.value === policyName.trim()
      ? rejectedName.message
      : validatedSteps.has(STEP_INDEX.review)
        ? validateInlinePolicyName(policyName, takenNames, name)
        : undefined;

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > activeStepIndex) {
      setValidatedSteps((current) => new Set([...current, activeStepIndex]));
      if (validateDocument(document, editorMode, draft) !== undefined) return;
    }
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    setValidatedSteps((current) => new Set([...current, STEP_INDEX.review]));
    if (validateDocument(document, editorMode, draft) !== undefined) {
      setActiveStepIndex(STEP_INDEX.permissions);
      return;
    }
    if (validateInlinePolicyName(policyName, takenNames, name) !== undefined) return;
    const trimmedName = policyName.trim();
    createPolicy.mutate(
      { policyName: trimmedName, document },
      {
        onSuccess: () => {
          flash.reportSuccess(`Policy ${trimmedName} created.`);
          navigate(principalPath);
        },
        onError: (error) => {
          // The name was given to another policy since the page listed them
          if (error.status === HTTP_CONFLICT) {
            setRejectedName({ value: trimmedName, message: error.message });
            return;
          }
          flash.reportFailure(error, 'Failed to create policy');
          if (error.status === HTTP_BAD_REQUEST) {
            setRejectedDocument({ value: document, message: error.message });
            setActiveStepIndex(STEP_INDEX.permissions);
          }
        },
      },
    );
  }

  const steps: WizardProps.Step[] = [
    {
      title: 'Specify permissions',
      info: <InfoLink topic="Specify permissions" />,
      description:
        'Add permissions by selecting services, actions, resources, and conditions. Build permission statements using the JSON editor.',
      content: (
        <PolicyEditorContainer
          document={document}
          draft={draft}
          errorText={documentError}
          mode={editorMode}
          onModeChange={setEditorMode}
          onChange={(changedDocument, changedDraft) => {
            setDocument(changedDocument);
            setDraft(changedDraft);
          }}
        />
      ),
    },
    {
      title: 'Review and create',
      info: <InfoLink topic="Review and create" />,
      description: `Review the permissions and name the policy. It is embedded in ${name}.`,
      content: (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Policy details</Header>}>
            <FormField
              label="Policy name"
              description="Enter a meaningful name to identify this policy."
              constraintText={NAME_CONSTRAINT}
              errorText={nameError}
            >
              <Input
                value={policyName}
                placeholder="Enter a policy name"
                ariaLabel="Policy name"
                onChange={({ detail }) => setPolicyName(detail.value)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                actions={
                  <Button onClick={() => setActiveStepIndex(STEP_INDEX.permissions)}>Edit</Button>
                }
              >
                Permissions defined in this policy
              </Header>
            }
          >
            <PolicySummaryView document={document} />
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
      onCancel={() => navigate(principalPath)}
      onSubmit={submit}
    />
  );
}

export function CreateRoleInlinePolicyPage() {
  return <CreateInlinePolicyPage kind="role" />;
}

export function CreateUserInlinePolicyPage() {
  return <CreateInlinePolicyPage kind="user" />;
}

export function CreateGroupInlinePolicyPage() {
  return <CreateInlinePolicyPage kind="group" />;
}
