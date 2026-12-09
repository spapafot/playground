import { Alert, Grid, TextField } from '@aws-amplify/ui-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { invalidateAmplifyApp } from '../amplify-queries';
import { DeploymentSourceFields } from '../deployments/DeploymentSourceFields';
import { deploymentsApi } from '../deployments/deployments-api';
import {
  EMPTY_SOURCE_FORM,
  hasSource,
  sourceFromForm,
  sourceProblem,
  type DeploymentSourceFormValue,
} from '../deployments/deployment-source-form';
import { AmplifyCreateLayout, useAmplifyToast } from '../ui';
import { createApi, type ManualAppResult } from './create-api';
import { CreateFooter, CreateHeading, MANUAL_STEPS } from './CreateFooter';
import { appNameProblem, branchNameProblem, errorMessage } from './create-validation';

const DEFAULT_BRANCH_NAME = 'staging';
const APP_NAME_DIGITS = 4;

/** "app" and four random digits, as the console prefills the name. */
function defaultAppName(): string {
  const digits = Math.floor(Math.random() * 10 ** APP_NAME_DIGITS);
  return `app${String(digits).padStart(APP_NAME_DIGITS, '0')}`;
}

/** Create app without Git: names, then a zip, an S3 location or a URL (captures 04-07, 09). */
export function ManualDeployPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useAmplifyToast();
  const [appName, setAppName] = useState(defaultAppName);
  const [branchName, setBranchName] = useState(DEFAULT_BRANCH_NAME);
  const [source, setSource] = useState<DeploymentSourceFormValue>(EMPTY_SOURCE_FORM);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);

  const appNameError = isSubmitted ? appNameProblem(appName) : null;
  const branchNameError = isSubmitted ? branchNameProblem(branchName) : null;
  const sourceError = isSubmitted ? sourceProblem(source) : null;

  async function saveAndDeploy(): Promise<void> {
    setIsSubmitted(true);
    const deployment = sourceFromForm(source);
    if (appNameProblem(appName) || branchNameProblem(branchName) || !deployment) {
      return;
    }
    setIsSubmitting(true);
    setCreateError(null);
    let created: ManualAppResult;
    try {
      created = await createApi.createManualApp({
        appName: appName.trim(),
        branchName: branchName.trim(),
      });
    } catch (error) {
      setCreateError(error);
      setIsSubmitting(false);
      return;
    }
    const { appId } = created.app;
    try {
      await deploymentsApi.deploy(appId, created.branch.branchName, deployment);
    } catch (error) {
      // The app stays: the overview shows it with the failure, as the spec asks.
      toast.show({
        type: 'error',
        message: `Created ${created.app.name}, but the deployment failed: ${errorMessage(error)}`,
      });
    }
    void invalidateAmplifyApp(queryClient, appId);
    navigate(amplifyPaths.overview(appId));
  }

  return (
    <AmplifyCreateLayout steps={MANUAL_STEPS} currentStep={1}>
      <CreateHeading
        title="Start a manual deployment"
        description="Manually upload objects to deploy your app. You can choose to drag and drop the artifacts directly, pull a zip from an existing S3 bucket or any other URL."
      />
      {/* The console lays these two out as plain flex columns, so the label sits 16px above. */}
      <Grid templateColumns="1fr 1fr" gap="medium">
        <TextField
          gap="medium"
          label="App name"
          value={appName}
          onChange={(event) => setAppName(event.target.value)}
          hasError={Boolean(appNameError)}
          errorMessage={appNameError ?? undefined}
        />
        <TextField
          gap="medium"
          label="Branch name"
          value={branchName}
          onChange={(event) => setBranchName(event.target.value)}
          hasError={Boolean(branchNameError)}
          errorMessage={branchNameError ?? undefined}
        />
      </Grid>
      <DeploymentSourceFields
        value={source}
        onChange={setSource}
        showZipAlert
        error={sourceError}
      />
      {createError !== null && (
        <Alert variation="error" heading="The app could not be created">
          {errorMessage(createError)}
        </Alert>
      )}
      <CreateFooter
        onCancel={() => navigate(amplifyPaths.createSource)}
        onPrevious={() => navigate(amplifyPaths.createSource)}
        primaryLabel="Save and deploy"
        primaryDisabled={!hasSource(source)}
        isSubmitting={isSubmitting}
        onPrimary={() => void saveAndDeploy()}
      />
    </AmplifyCreateLayout>
  );
}
