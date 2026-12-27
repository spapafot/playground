import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { LightsailTagsField, OLDER_FORM_TAGS_DESCRIPTION } from '../components/LightsailTagsField';
import { LocationSection } from '../components/LocationSection';
import { lightsailPaths, SNAPSHOT_SEARCH_PARAM } from '../lightsail-paths';
import { useDatabaseBlueprints, useDatabaseBundles } from '../lightsail-queries';
import {
  defaultBlueprintId,
  defaultBundleId,
  initialCreateDatabaseForm,
  toCreateDatabaseInput,
  validateCreateDatabaseForm,
  type CreateDatabaseForm,
} from './create-database-form';
import { CredentialsSection } from './CredentialsSection';
import { DatabasePlanSection } from './DatabasePlanSection';
import { nextDatabaseName } from './databases-format';
import { useCreateDatabase, useDatabases, useDatabaseSnapshot } from './databases-queries';
import { EngineSection } from './EngineSection';
import { SnapshotSourceSection } from './SnapshotSourceSection';
import { useSubmitOnce } from '../components/use-submit-once';

const TITLE = 'Create a database';

/**
 * "Create a database" (captured; the console's older library becomes Cloudscape). With
 * ?snapshot=<name> it creates a copy of that database snapshot instead.
 */
export function CreateDatabasePage() {
  const [searchParams] = useSearchParams();
  const snapshotName = searchParams.get(SNAPSHOT_SEARCH_PARAM);
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-database');
  const blueprints = useDatabaseBlueprints();
  const bundles = useDatabaseBundles();
  const databases = useDatabases();
  const snapshot = useDatabaseSnapshot(snapshotName);
  const createDatabase = useCreateDatabase();
  const submitOnce = useSubmitOnce(createDatabase);
  const [draft, setDraft] = useState<CreateDatabaseForm>(initialCreateDatabaseForm);
  const [isNameEdited, setNameEdited] = useState(false);
  const [isSubmitted, setSubmitted] = useState(false);

  const existingNames = (databases.data ?? []).map((database) => database.name);
  const sourceSnapshot = snapshotName === null ? null : (snapshot.data ?? null);
  const form: CreateDatabaseForm = {
    ...draft,
    name: isNameEdited ? draft.name : nextDatabaseName(existingNames),
    blueprintId: draft.blueprintId ?? defaultBlueprintId(blueprints.data ?? [], draft.engine),
    bundleId: draft.bundleId ?? defaultBundleId(bundles.data ?? [], sourceSnapshot),
  };
  const validation = { existingNames, isFromSnapshot: snapshotName !== null };
  const errors = isSubmitted ? validateCreateDatabaseForm(form, validation) : null;

  function update(changes: Partial<CreateDatabaseForm>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  // No <form> element: the shared location block has buttons that would submit it
  function submit(): void {
    setSubmitted(true);
    if (validateCreateDatabaseForm(form, validation)) return;
    const name = form.name.trim();
    submitOnce(toCreateDatabaseInput(form, snapshotName), {
      onSuccess: () => {
        flash.reportSuccess(`Started creating database ${name}.`);
        navigate(lightsailPaths.databases);
      },
      onError: (error) => flash.reportFailure(error, `Failed to create database ${name}`),
    });
  }

  function renderContent() {
    if (snapshotName !== null && isNotFound(snapshot.error)) {
      return (
        <NotFoundState
          title="Snapshot not found"
          message={`The database snapshot ${snapshotName} does not exist in this Region.`}
          backHref={lightsailPaths.databases}
          backText="Go to Databases"
        />
      );
    }
    const failed = [blueprints, bundles, ...(snapshotName === null ? [] : [snapshot])].find(
      (query) => query.error,
    );
    if (failed?.error) {
      return (
        <ResourceErrorAlert
          error={failed.error}
          resourceLabel="the database options"
          onRetry={() => void failed.refetch()}
        />
      );
    }
    if (!blueprints.data || !bundles.data || (snapshotName !== null && !sourceSnapshot)) {
      return <LoadingState text="Loading database options" />;
    }

    return (
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createDatabase.isPending} onClick={submit}>
              Create database
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection
            title="Database location"
            resourceLabel="database"
            zone={form.availabilityZone}
            onZoneChange={(availabilityZone) => update({ availabilityZone })}
          />
          {sourceSnapshot && <SnapshotSourceSection snapshot={sourceSnapshot} />}
          {!sourceSnapshot && (
            <EngineSection
              blueprints={blueprints.data}
              engine={form.engine}
              blueprintId={form.blueprintId}
              onChange={(engine, blueprintId) => update({ engine, blueprintId })}
              errorText={errors?.blueprintId}
            />
          )}
          {!sourceSnapshot && <CredentialsSection form={form} onChange={update} errors={errors} />}
          <DatabasePlanSection
            bundles={bundles.data}
            bundleId={form.bundleId}
            onChange={(bundleId) => update({ bundleId })}
            snapshot={sourceSnapshot}
            errorText={errors?.bundleId}
          />
          <Container
            header={
              <Header variant="h2" description="Your Lightsail resources must have unique names.">
                Identify your database
              </Header>
            }
          >
            <FormField
              label="Database name"
              constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
              errorText={errors?.name}
            >
              <Input
                value={form.name}
                onChange={({ detail }) => {
                  setNameEdited(true);
                  update({ name: detail.value });
                }}
              />
            </FormField>
          </Container>
          <LightsailTagsField
            title="Tagging options"
            description={OLDER_FORM_TAGS_DESCRIPTION}
            tags={form.tags}
            onChange={(tags) => update({ tags })}
            keyErrors={Object.fromEntries(
              (errors?.tagKeys ?? []).map((error, index) => [index, error]),
            )}
          />
        </SpaceBetween>
      </Form>
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{TITLE}</Header>}>{renderContent()}</ContentLayout>
  );
}
