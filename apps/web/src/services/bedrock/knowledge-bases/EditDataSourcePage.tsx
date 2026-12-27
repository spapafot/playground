import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { isMissingResource } from '../bedrock-errors';
import { hasErrors } from '../components/form-errors';
import { refusedLocation, refusedLocationError } from '../components/refused-location';
import { useModelName } from '../components/use-model-name';
import {
  describeDataSourceEdit,
  reapplyDataSourceEdit,
  toDataSourceChanges,
  toDataSourceEdit,
  validateDataSourceEdit,
} from './data-source-edit';
import { DataDeletionPolicyField } from './DataDeletionPolicyField';
import { DataSourceLocationField } from './DataSourceLocationField';
import { DataSourceNameField } from './DataSourceNameField';
import { hasSyncs, MANAGED_CONNECTOR_TYPE } from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { knowledgeBasesKeys, useDataSource, useUpdateDataSource } from './knowledge-bases-queries';
import type { DataSource, UpdateDataSourceInput } from './knowledge-bases-types';
import { formatChunking } from './vector/chunking-form';
import { ParserFields } from './vector/ParserFields';
import { TransientDataKeyFields } from './vector/TransientDataKeyFields';

const CHUNKING_LABEL = 'Chunking strategy';
const NEXT_SYNC_TEXT =
  'After a change, the next sync reads the new location and removes the documents of the old one from the Knowledge Base.';

function locationConstraint({ bucketOwnerAccountId }: DataSource): string {
  if (!bucketOwnerAccountId) return NEXT_SYNC_TEXT;
  return `${NEXT_SYNC_TEXT} The data source names account ${bucketOwnerAccountId} as the owner of the bucket. This goes away when you choose another bucket.`;
}

/** A new location or parser counts from the next sync on. */
function successText(dataSource: DataSource, { s3Uri, parsing }: UpdateDataSourceInput): string {
  const saved = `Data source ${dataSource.name} updated.`;
  const needsSync = hasSyncs(dataSource) && (s3Uri !== undefined || parsing !== undefined);
  return needsSync ? `${saved} Sync it to apply the change to its documents.` : saved;
}

function EditDataSourceForm({ dataSource }: { dataSource: DataSource }) {
  const { id: dataSourceId, knowledgeBaseId } = dataSource;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const modelName = useModelName();
  const updateDataSource = useUpdateDataSource();
  const form = useEditForm(
    knowledgeBasesKeys.dataSource(knowledgeBaseId, dataSourceId),
    dataSource,
    toDataSourceEdit,
    { reapply: reapplyDataSourceEdit, describe: describeDataSourceEdit },
  );
  const { values, opened, change } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateDataSourceEdit(values, opened);
  const refused = refusedLocation(updateDataSource.error, updateDataSource.variables?.input.s3Uri);
  const shown = hasSubmitted
    ? { ...errors, s3Uri: errors.s3Uri ?? refusedLocationError(refused, values.s3Uri) }
    : null;
  const detailsPath = knowledgeBasesPaths.dataSource(knowledgeBaseId, dataSourceId);
  // A managed Knowledge Base parses and chunks on its own
  const hasIngestionSettings = dataSource.type !== MANAGED_CONNECTOR_TYPE;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const input = toDataSourceChanges(opened, values, form.state);
    if (!input) {
      navigate(detailsPath);
      return;
    }
    updateDataSource.mutate(
      { knowledgeBaseId, dataSourceId, input },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: successText(updated, input) });
          navigate(detailsPath);
        },
        onError: (error) => form.reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit data source</Header>}
        errorText={
          refused
            ? undefined
            : saveFailure(updateDataSource.error, 'Failed to save the data source')?.content
        }
        actions={
          <FormActions
            submitLabel="Submit"
            isSubmitting={updateDataSource.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Data source</Header>}>
            <SpaceBetween size="l">
              <DataSourceNameField
                value={values.name}
                errorText={shown?.name}
                onChange={(name) => change({ name })}
              />
              <FormField
                label={
                  <>
                    Data source description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 200 characters."
                errorText={shown?.description}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Data source description"
                  placeholder="Enter description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              {dataSource.s3Uri !== null && (
                <DataSourceLocationField
                  value={values.s3Uri}
                  errorText={shown?.s3Uri}
                  constraintText={locationConstraint(form.state)}
                  onChange={(s3Uri) => change({ s3Uri })}
                />
              )}
              {hasIngestionSettings && (
                <ParserFields
                  value={values}
                  storedParser={opened.parser}
                  modelName={values.parserModelArn ? modelName(values.parserModelArn) : null}
                  errors={shown}
                  onChange={change}
                  onModelChange={({ invocationArn }) => change({ parserModelArn: invocationArn })}
                />
              )}
              {hasIngestionSettings && (
                <FormField
                  label={CHUNKING_LABEL}
                  info={<InfoLink topic={CHUNKING_LABEL} />}
                  description="The chunking strategy can't be modified after you create the data source."
                >
                  <Box>{formatChunking(dataSource.chunking)}</Box>
                </FormField>
              )}
              {hasIngestionSettings && (
                <ExpandableSection
                  defaultExpanded
                  headerText={
                    <>
                      Advanced settings - <i>optional</i>
                    </>
                  }
                >
                  <SpaceBetween size="m">
                    <TransientDataKeyFields
                      value={values}
                      errorText={shown?.kmsKeyArn}
                      onChange={change}
                    />
                    <DataDeletionPolicyField
                      value={values.dataDeletionPolicy}
                      onChange={(dataDeletionPolicy) => change({ dataDeletionPolicy })}
                    />
                  </SpaceBetween>
                </ExpandableSection>
              )}
            </SpaceBetween>
          </Container>
          {form.hasChanged && (
            <ChangedFieldsAlert setting="The data source" replaced={form.replaced} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/**
 * Edit data source, built without a capture from the AWS guide ("Edit", then "Submit") and the
 * fields of "Add data source".
 */
export function EditDataSourcePage() {
  const { knowledgeBaseId = '', dataSourceId = '' } = useParams();
  const query = useDataSource(knowledgeBaseId, dataSourceId);
  const { error, refetch } = query;
  const dataSource = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Data source not found"
        message={`The Knowledge Base has no data source with the ID ${dataSourceId}.`}
        backHref={knowledgeBasesPaths.knowledgeBase(knowledgeBaseId)}
        backText="View the Knowledge Base"
      />
    );
  }
  if (dataSource) {
    return (
      <OpenedForm openedWith={dataSource}>
        {(opened) => <EditDataSourceForm dataSource={opened} />}
      </OpenedForm>
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="data source"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading data source" />;
}
