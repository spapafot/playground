import { Alert, Button, Card, Flex, Grid, Heading } from '@aws-amplify/ui-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { invalidateAmplifyApp } from '../amplify-queries';
import { AmplifyCreateLayout, CardField, HEADING_FONT_SIZE, Icon, PageHeading } from '../ui';
import { createApi, type GitAppInput } from './create-api';
import { CreateFooter, GIT_STEPS } from './CreateFooter';
import { errorMessage } from './create-validation';
import { buildSpecFor, clearGitDraft, getGitDraft, type GitDraft } from './git-draft';
import '../overview/overview.css';

const EMPTY_VALUE = '-';

/** The API body for the draft: variables as a map, optional parts left out when empty. */
export function gitAppInput(draft: GitDraft): GitAppInput {
  const monorepoRoot = draft.isMonorepo ? draft.monorepoRoot : undefined;
  const variables = Object.fromEntries(
    draft.environmentVariables
      .filter((row) => row.key.trim())
      .map((row) => [row.key.trim(), row.value]),
  );
  return {
    appName: draft.appName,
    repository: draft.repository,
    branchName: draft.branchName,
    monorepoRoot,
    buildSpec: buildSpecFor(draft.buildCommand, draft.outputDirectory, monorepoRoot),
    environmentVariables: Object.keys(variables).length > 0 ? variables : undefined,
    iamServiceRoleArn: draft.serviceRoleArn || undefined,
  };
}

/** Git step 4, built without a capture: the draft, then CreateApp, CreateBranch and a build. */
export function ReviewPage() {
  const draft = getGitDraft();
  if (!draft?.repository || !draft.appName) {
    return <Navigate to={amplifyPaths.createSource} replace />;
  }
  return <Review draft={draft} />;
}

function roleName(roleArn: string): string {
  return roleArn.split('/').pop() ?? roleArn;
}

function Review({ draft }: { draft: GitDraft }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const variableCount = draft.environmentVariables.filter((row) => row.key.trim()).length;

  async function saveAndDeploy(): Promise<void> {
    setIsSubmitting(true);
    setCreateError(null);
    try {
      const created = await createApi.createGitApp(gitAppInput(draft));
      clearGitDraft();
      void invalidateAmplifyApp(queryClient, created.app.appId);
      navigate(amplifyPaths.overview(created.app.appId));
    } catch (error) {
      setCreateError(error);
      setIsSubmitting(false);
    }
  }

  return (
    <AmplifyCreateLayout steps={GIT_STEPS} currentStep={3}>
      <PageHeading title="Review" />
      <ReviewCard title="Repository details" onEdit={() => navigate(amplifyPaths.createRepoBranch)}>
        <CardField label="Repository">{draft.repository}</CardField>
        <CardField label="Branch">{draft.branchName}</CardField>
        <CardField label="Monorepo root directory">
          {draft.isMonorepo ? draft.monorepoRoot : EMPTY_VALUE}
        </CardField>
      </ReviewCard>
      <ReviewCard title="App settings" onEdit={() => navigate(amplifyPaths.createAppSettings)}>
        <CardField label="App name">{draft.appName}</CardField>
        <CardField label="Frontend build command">{draft.buildCommand}</CardField>
        <CardField label="Build output directory">{draft.outputDirectory}</CardField>
        <CardField label="Service role">
          {draft.serviceRoleArn ? roleName(draft.serviceRoleArn) : EMPTY_VALUE}
        </CardField>
        <CardField label="Environment variables">
          {variableCount > 0 ? variableCount : EMPTY_VALUE}
        </CardField>
      </ReviewCard>
      {createError !== null && (
        <Alert variation="error" heading="The app could not be created">
          {errorMessage(createError)}
        </Alert>
      )}
      <CreateFooter
        onCancel={() => {
          clearGitDraft();
          navigate(amplifyPaths.apps);
        }}
        onPrevious={() => navigate(amplifyPaths.createAppSettings)}
        primaryLabel="Save and deploy"
        isSubmitting={isSubmitting}
        onPrimary={() => void saveAndDeploy()}
      />
    </AmplifyCreateLayout>
  );
}

function ReviewCard({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <Card variation="elevated">
      <Flex direction="column" gap="medium">
        <Flex justifyContent="space-between" alignItems="center">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            {title}
          </Heading>
          <Button
            size="small"
            className="pg-amp-icon-button"
            aria-label={`Edit ${title.toLowerCase()}`}
            onClick={onEdit}
          >
            <Icon name="pencil" size={16} />
            <span>Edit</span>
          </Button>
        </Flex>
        <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap="medium">
          {children}
        </Grid>
      </Flex>
    </Card>
  );
}
