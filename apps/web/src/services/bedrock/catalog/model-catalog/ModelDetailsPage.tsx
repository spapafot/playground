import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { bedrockPaths } from '../../bedrock-paths';
import { useModelOptions } from '../../bedrock-queries';
import type { FoundationModel } from '../../bedrock-types';
import { profilesForModel } from '../../components/model-selection';
import {
  formatCustomizations,
  formatInferenceTypes,
  formatLifecycleStatus,
  formatModalities,
  formatProfileRegions,
  formatStreaming,
  hasTextOutput,
} from '../catalog-format';
import { catalogPaths } from '../catalog-paths';
import { useFoundationModel } from '../catalog-queries';
import { isMissingResource } from '../../bedrock-errors';

/** GetFoundationModel answers 400 ValidationException for an id it does not know. */
function isUnknownModel(error: ApiError | null): boolean {
  return isMissingResource(error);
}

function ModelDetails({ model }: { model: FoundationModel }) {
  return (
    <Container header={<Header variant="h2">Model details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Model ID',
            value: (
              <CopyableValue label="Model ID" value={model.modelId}>
                {model.modelId}
              </CopyableValue>
            ),
          },
          {
            label: 'Model ARN',
            value: (
              <CopyableValue label="Model ARN" value={model.modelArn}>
                {model.modelArn}
              </CopyableValue>
            ),
          },
          { label: 'Provider', value: model.providerName },
          { label: 'Input modalities', value: formatModalities(model.inputModalities) },
          { label: 'Output modalities', value: formatModalities(model.outputModalities) },
          { label: 'Response streaming', value: formatStreaming(model.responseStreamingSupported) },
          { label: 'Inference types', value: formatInferenceTypes(model.inferenceTypesSupported) },
          { label: 'Customizations', value: formatCustomizations(model.customizationsSupported) },
          { label: 'Lifecycle status', value: formatLifecycleStatus(model.lifecycleStatus) },
        ]}
      />
    </Container>
  );
}

function CrossRegionProfiles({ model }: { model: FoundationModel }) {
  const { data, error, isPending, refetch } = useModelOptions();
  const profiles = data ? profilesForModel(model, data.inferenceProfiles) : [];
  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="inference profiles"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={profiles}
        trackBy="id"
        loading={isPending}
        loadingText="Loading inference profiles"
        wrapLines
        header={
          <Header
            counter={data ? `(${profiles.length})` : undefined}
            description="System inference profiles that route requests for this model across Regions."
          >
            Cross-region inference
          </Header>
        }
        columnDefinitions={[
          {
            id: 'name',
            header: 'Inference profile name',
            cell: (profile) => profile.name,
            isRowHeader: true,
          },
          { id: 'id', header: 'Inference profile ID', cell: (profile) => profile.id },
          {
            id: 'regions',
            header: 'Destination Regions',
            cell: (profile) => formatProfileRegions(profile.modelArns),
          },
        ]}
        empty={
          <EmptyState
            title="No inference profiles"
            description="No system inference profile routes to this model."
          />
        }
      />
    </SpaceBetween>
  );
}

/**
 * One serverless model (built without a capture): what the catalog knows about it, the system
 * inference profiles that serve it and "Open in playground" for models with text output.
 */
export function ModelDetailsPage() {
  const { modelId = '' } = useParams();
  const navigate = useNavigate();
  const { data: model, error, isPending, refetch } = useFoundationModel(modelId);

  if (isUnknownModel(error)) {
    return (
      <NotFoundState
        title="Model not found"
        message={error?.message ?? `The model catalog has no model ${modelId}.`}
        backHref={bedrockPaths.modelCatalog}
        backText="Go to the model catalog"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="model" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !model) return <LoadingState text="Loading model" />;
    return (
      <SpaceBetween size="l">
        <ModelDetails model={model} />
        <CrossRegionProfiles model={model} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={model ? `By ${model.providerName}` : undefined}
          actions={
            model &&
            hasTextOutput(model) && (
              <Button
                variant="primary"
                onClick={() => navigate(catalogPaths.playgroundWithModel(model.modelId))}
              >
                Open in playground
              </Button>
            )
          }
        >
          {model?.modelName ?? modelId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
