import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { NoTrainingAlert } from '../components/NoTrainingAlert';
import { DataContainer, HyperparametersContainer } from '../components/CustomizationDetails';
import { StatusCell } from '../../components/StatusCell';
import { useBaseModels } from '../components/use-base-models';
import {
  arnLastSegment,
  formatCustomizationType,
  modelStatus,
  sourceModelItems,
} from '../customization-format';
import { customizationPaths } from '../customization-paths';
import { useCustomModel } from '../customization-queries';
import type { CustomModel } from '../customization-types';
import { CopyCustomModelModal } from './CopyCustomModelModal';
import { DeleteCustomModelModal } from './DeleteCustomModelModal';
import { isMissingResource } from '../../bedrock-errors';

function ModelContent({ model }: { model: CustomModel }) {
  const baseModels = useBaseModels();
  return (
    <SpaceBetween size="l">
      <NoTrainingAlert />
      {model.failureMessage && (
        <Alert type="error" header="The model failed">
          {model.failureMessage}
        </Alert>
      )}
      <Container header={<Header variant="h2">Model details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Model name', value: model.name },
            { label: 'Model ARN', value: <CopyableValue label="Model ARN" value={model.arn} /> },
            { label: 'Status', value: <StatusCell status={modelStatus(model.status)} /> },
            ...sourceModelItems('Base model', model, baseModels),
            {
              label: 'Customization type',
              value: model.copiedFromArn
                ? 'Copy'
                : formatCustomizationType(model.customizationType),
            },
            { label: 'Creation time', value: formatDateTime(model.creationTime) },
            { label: 'KMS key', value: model.kmsKeyArn ?? 'AWS owned key' },
            model.copiedFromArn
              ? {
                  label: 'Copied from',
                  value: (
                    <RouterLink href={customizationPaths.model(model.copiedFromArn)}>
                      {arnLastSegment(model.copiedFromArn)}
                    </RouterLink>
                  ),
                }
              : {
                  label: 'Job',
                  value: model.jobArn ? (
                    <RouterLink href={customizationPaths.job(model.jobArn)}>
                      {model.jobName ?? arnLastSegment(model.jobArn)}
                    </RouterLink>
                  ) : (
                    EMPTY_VALUE
                  ),
                },
          ]}
        />
      </Container>
      {/* Bedrock tells of a copy only which model it was made from */}
      {!model.copiedFromArn && (
        <DataContainer
          trainingDataS3Uri={model.trainingDataS3Uri}
          invocationLogs={model.invocationLogs}
          validationDataS3Uris={model.validationDataS3Uris}
          outputDataS3Uri={model.outputDataS3Uri}
        />
      )}
      {!model.copiedFromArn && !model.distillation && (
        <HyperparametersContainer hyperParameters={model.hyperParameters} />
      )}
    </SpaceBetween>
  );
}

/**
 * Built without a capture. There is no "Open in playground": the emulator's Converse refuses
 * custom model ARNs (404).
 */
export function CustomModelDetailPage() {
  const { modelArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: model, error, isPending, refetch } = useCustomModel(modelArn);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCopying, setIsCopying] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Custom model not found"
        message={`Custom model ${arnLastSegment(modelArn)} does not exist in the emulator.`}
        backHref={customizationPaths.customModels}
        backText="Go to Custom models"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="custom model"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !model) return <LoadingState text="Loading custom model" />;
    return <ModelContent model={model} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            model && (
              <SpaceBetween direction="horizontal" size="xs">
                {model.status === 'Active' && (
                  <Button onClick={() => setIsCopying(true)}>Copy</Button>
                )}
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
              </SpaceBetween>
            )
          }
        >
          {model?.name ?? arnLastSegment(modelArn)}
        </Header>
      }
    >
      {renderContent()}
      {isCopying && model && (
        <CopyCustomModelModal
          model={model}
          onDismiss={() => setIsCopying(false)}
          onCopied={() => navigate(customizationPaths.customModels)}
        />
      )}
      {isDeleting && model && (
        <DeleteCustomModelModal
          model={model}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(customizationPaths.customModels)}
        />
      )}
    </ContentLayout>
  );
}
