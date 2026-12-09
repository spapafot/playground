import {
  Accordion,
  Button,
  Card,
  Flex,
  Grid,
  Heading,
  SelectField,
  Text,
  TextField,
} from '@aws-amplify/ui-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

import { useRoles } from '../../iam/iam-queries';
import { amplifyPaths } from '../amplify-paths';
import { AmplifyCreateLayout, CodeEditorCard, HEADING_FONT_SIZE, Icon, PageHeading } from '../ui';
import { CreateFooter, GIT_STEPS } from './CreateFooter';
import { appNameProblem, REQUIRED, variableNameProblem } from './create-validation';
import {
  buildSpecFor,
  clearGitDraft,
  getGitDraft,
  repositoryName,
  updateGitDraft,
  type EnvironmentVariableRow,
  type GitDraft,
} from './git-draft';
import '../overview/overview.css';

/** Git step 3, built without a capture: name, build settings, service role, variables. */
export function AppSettingsPage() {
  const draft = getGitDraft();
  if (!draft?.repository) {
    return <Navigate to={amplifyPaths.createSource} replace />;
  }
  return <AppSettingsForm draft={draft} />;
}

function AppSettingsForm({ draft }: { draft: GitDraft }) {
  const navigate = useNavigate();
  const roles = useRoles();
  const [appName, setAppName] = useState(draft.appName || repositoryName(draft.repository));
  const [buildCommand, setBuildCommand] = useState(draft.buildCommand);
  const [outputDirectory, setOutputDirectory] = useState(draft.outputDirectory);
  const [serviceRoleArn, setServiceRoleArn] = useState(draft.serviceRoleArn);
  const [variables, setVariables] = useState<EnvironmentVariableRow[]>(draft.environmentVariables);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const appNameError = appNameProblem(appName);
  const buildCommandError = buildCommand.trim() ? null : REQUIRED;
  const outputDirectoryError = outputDirectory.trim() ? null : REQUIRED;
  const variableErrors = variables.map((row, index) =>
    variableNameProblem(
      row.key.trim(),
      variables.slice(0, index).map((other) => other.key.trim()),
    ),
  );
  const isValid =
    !appNameError &&
    !buildCommandError &&
    !outputDirectoryError &&
    variableErrors.every((problem) => problem === null);

  function shown(problem: string | null): string | undefined {
    return isSubmitted ? (problem ?? undefined) : undefined;
  }

  function save(): void {
    updateGitDraft({
      appName: appName.trim(),
      buildCommand: buildCommand.trim(),
      outputDirectory: outputDirectory.trim(),
      serviceRoleArn,
      environmentVariables: variables,
    });
  }

  function updateRow(id: number, changes: Partial<EnvironmentVariableRow>): void {
    setVariables((rows) => rows.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  }

  function addRow(): void {
    setVariables((rows) => [
      ...rows,
      { id: Math.max(0, ...rows.map((row) => row.id)) + 1, key: '', value: '' },
    ]);
  }

  const buildSpec = buildSpecFor(
    buildCommand.trim() || '<build command>',
    outputDirectory.trim() || '<output directory>',
    draft.isMonorepo ? draft.monorepoRoot : undefined,
  );

  return (
    <AmplifyCreateLayout steps={GIT_STEPS} currentStep={2}>
      <PageHeading title="App settings" />
      <TextField
        label="App name"
        value={appName}
        onChange={(event) => setAppName(event.target.value)}
        hasError={Boolean(shown(appNameError))}
        errorMessage={shown(appNameError)}
      />
      <Card variation="outlined">
        <Flex direction="column" gap="medium">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            Build settings
          </Heading>
          <Grid templateColumns="1fr 1fr" gap="medium">
            <TextField
              label="Frontend build command"
              value={buildCommand}
              onChange={(event) => setBuildCommand(event.target.value)}
              hasError={Boolean(shown(buildCommandError))}
              errorMessage={shown(buildCommandError)}
            />
            <TextField
              label="Build output directory"
              value={outputDirectory}
              onChange={(event) => setOutputDirectory(event.target.value)}
              hasError={Boolean(shown(outputDirectoryError))}
              errorMessage={shown(outputDirectoryError)}
            />
          </Grid>
          <CodeEditorCard
            fileName="amplify.yml"
            value={buildSpec}
            language="yaml"
            readOnly
            ariaLabel="Build specification"
          />
        </Flex>
      </Card>
      <SelectField
        label="Service role - optional"
        value={serviceRoleArn}
        onChange={(event) => setServiceRoleArn(event.target.value)}
        descriptiveText={roles.isError ? 'The IAM roles could not be loaded.' : undefined}
      >
        <option value="">No service role</option>
        {(roles.data ?? []).map((role) => (
          <option key={role.arn} value={role.arn}>
            {role.roleName}
          </option>
        ))}
      </SelectField>
      <Accordion.Container
        className="pg-amp-expander"
        defaultValue={draft.environmentVariables.length > 0 ? ['advanced'] : []}
      >
        <Accordion.Item value="advanced">
          <Accordion.Trigger>
            <span className="pg-amp-expander-caret">
              <Icon name="caret-down" size={20} />
            </span>
            Advanced settings
          </Accordion.Trigger>
          <Accordion.Content>
            <Flex direction="column" gap="small">
              <Text fontWeight="bold">Environment variables</Text>
              {variables.map((row, index) => (
                <Flex key={row.id} gap="small" alignItems="flex-end">
                  <TextField
                    flex="1"
                    label="Key"
                    value={row.key}
                    onChange={(event) => updateRow(row.id, { key: event.target.value })}
                    hasError={Boolean(shown(variableErrors[index] ?? null))}
                    errorMessage={shown(variableErrors[index] ?? null)}
                  />
                  <TextField
                    flex="1"
                    label="Value"
                    value={row.value}
                    onChange={(event) => updateRow(row.id, { value: event.target.value })}
                  />
                  <Button
                    aria-label={`Remove variable ${index + 1}`}
                    onClick={() =>
                      setVariables((rows) => rows.filter((other) => other.id !== row.id))
                    }
                  >
                    <Icon name="trash-2" size={16} />
                    <span>Remove</span>
                  </Button>
                </Flex>
              ))}
              <Button isFullWidth onClick={addRow}>
                Add new
              </Button>
            </Flex>
          </Accordion.Content>
        </Accordion.Item>
      </Accordion.Container>
      <CreateFooter
        onCancel={() => {
          clearGitDraft();
          navigate(amplifyPaths.apps);
        }}
        onPrevious={() => {
          save();
          navigate(amplifyPaths.createRepoBranch);
        }}
        primaryLabel="Next"
        onPrimary={() => {
          setIsSubmitted(true);
          if (isValid) {
            save();
            navigate(amplifyPaths.createReview);
          }
        }}
      />
    </AmplifyCreateLayout>
  );
}
