import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { FormWizard } from '../../../components/FormWizard';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { isSameJson } from '../../../utils/json';
import { useFormFlash } from '../../../shell/use-form-flash';
import type { VisualPolicy } from '../policy-visual/policy-visual-model';
import { PolicySummaryView } from '../policy-visual/PolicySummaryView';
import { formatPolicyDocument } from '../iam-format';
import { isPolicyArn, policyNameFromArn } from '../iam-names';
import { iamPaths } from '../iam-paths';
import { iamQueryKeys, useCreatePolicyVersion, usePolicy } from '../iam-queries';
import type { PolicyDetail } from '../iam-types';
import {
  type EditorMode,
  POLICY_WIZARD_I18N,
  STEP_INDEX,
  validateDocument,
} from './policy-form-model';
import { PolicyEditorContainer } from './PolicyEditorContainer';

const HTTP_BAD_REQUEST = 400;

/** Saving creates a new policy version, as the console's edit does (built without a capture). */
function EditPolicyWizard({ policy }: { policy: PolicyDetail }) {
  const policyArn = policy.arn;
  const navigate = useNavigate();
  const flash = useFormFlash('iam-edit-policy');
  const createVersion = useCreatePolicyVersion(policyArn);
  const policyName = policyNameFromArn(policyArn);
  const opened = useLoadedState(iamQueryKeys.policy(policyArn), policy);
  const [document, setDocument] = useState(() => formatPolicyDocument(policy.document));
  const [draft, setDraft] = useState<VisualPolicy | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.permissions);
  const [hasTriedNext, setHasTriedNext] = useState(false);
  const [rejection, setRejection] = useState<{ document: string; message: string } | null>(null);
  const policyPath = iamPaths.policy(policyArn);
  const documentError =
    rejection?.document === document
      ? rejection.message
      : hasTriedNext
        ? validateDocument(document, editorMode, draft)
        : undefined;

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > activeStepIndex) {
      setHasTriedNext(true);
      if (validateDocument(document, editorMode, draft)) return;
    }
    setActiveStepIndex(requestedStepIndex);
  }

  function save(): void {
    if (isSameJson(document, opened.state.document)) {
      navigate(policyPath);
      return;
    }
    const { defaultVersionId } = opened.state;
    createVersion.mutate(
      // A version that does not become the default one undoes nothing
      { document, setAsDefault, loaded: setAsDefault ? { defaultVersionId } : undefined },
      {
        onSuccess: (version) => {
          flash.reportSuccess(`Policy ${policyName} updated with version ${version.versionId}.`);
          navigate(policyPath);
        },
        onError: (error) => {
          if (opened.reloadAfter(error)) return;
          flash.reportFailure(error, 'Failed to update policy');
          if (error.status === HTTP_BAD_REQUEST) {
            setRejection({ document, message: error.message });
            setActiveStepIndex(STEP_INDEX.permissions);
          }
        },
      },
    );
  }

  return (
    <FormWizard
      activeStepIndex={activeStepIndex}
      i18nStrings={POLICY_WIZARD_I18N}
      submitButtonText="Save changes"
      isLoadingNextStep={createVersion.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(policyPath)}
      onSubmit={save}
      steps={[
        {
          title: `Modify permissions in ${policyName}`,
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
          title: 'Review and save',
          description: 'Review the permissions, then save your changes.',
          content: (
            <SpaceBetween size="l">
              <Container header={<Header variant="h2">Permissions defined in this policy</Header>}>
                <PolicySummaryView document={document} />
              </Container>
              <Container header={<Header variant="h2">Set as default</Header>}>
                <FormField description="Saving creates a new version of the policy. A policy can have up to 5 versions.">
                  <Checkbox
                    checked={setAsDefault}
                    onChange={({ detail }) => setSetAsDefault(detail.checked)}
                  >
                    Set this new version as the default.
                  </Checkbox>
                </FormField>
              </Container>
              {opened.hasChanged && (
                <ChangedPolicyAlert policyName="policy" storedPolicy={opened.state.document} />
              )}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}

export function EditPolicyPage() {
  const { arn: policyArn = '' } = useParams();
  const query = usePolicy(policyArn);
  const policy = freshData(query);
  if (policy) return <EditPolicyWizard policy={policy} />;

  const { error, refetch } = query;
  if (isNotFound(error) || !isPolicyArn(policyArn)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`The policy ${policyArn} does not exist.`}
        backHref={iamPaths.policies}
        backText="Go to Policies"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading policy" />;
}
