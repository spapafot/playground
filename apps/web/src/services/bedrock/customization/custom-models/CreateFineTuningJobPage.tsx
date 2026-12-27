import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { JobForm } from '../../components/JobForm';
import { ModelSelectField } from '../../components/ModelSelectField';
import { S3LocationField } from '../../components/S3LocationField';
import { NoTrainingAlert } from '../components/NoTrainingAlert';
import { customizationPaths } from '../customization-paths';
import {
  CustomModelFields,
  JobConfigurationContainer,
  OutputDataContainer,
  ServiceAccessContainer,
} from '../form/CommonJobFields';
import { defaultHyperparameters } from '../form/hyperparameters';
import { HyperparametersFields } from '../form/HyperparametersFields';
import { useCustomizationJobForm } from '../form/use-customization-job-form';
import { VpcSettings } from '../form/VpcSettings';
import {
  initialFineTuningValues,
  supportsFineTuning,
  toCreateFineTuningJobInput,
  validateFineTuningForm,
} from './fine-tuning-form';

const TITLE = 'Create Fine-tuning job';
const DATA_PLACEHOLDER = 's3://bucket/path-to-your-data/';

export function CreateFineTuningJobPage() {
  const { values, errors, change, create, isSubmitting, errorText } = useCustomizationJobForm({
    initialValues: initialFineTuningValues,
    validate: validateFineTuningForm,
    toInput: toCreateFineTuningJobInput,
    jobLabel: 'Fine-tuning job',
  });
  const common = { values, errors, onChange: change };

  return (
    <JobForm
      title={TITLE}
      infoTopic={TITLE}
      description="Select the model you wish to fine-tune and submit your data location."
      submitLabel="Create job"
      cancelHref={customizationPaths.customModels}
      isSubmitting={isSubmitting}
      errorText={errorText}
      onSubmit={create}
    >
      <NoTrainingAlert />
      <JobConfigurationContainer
        {...common}
        description="Enter a name to identify the training job necessary to pre-train and create a new model."
      />
      <Container header={<Header variant="h2">Model details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Source model"
            description="Choose from a list of models that you wish to customize with using your own data."
            errorText={errors?.model}
          >
            <ModelSelectField
              value={values.model}
              onChange={(model) =>
                // Each model has its own hyperparameters and ranges
                change({ model, hyperParameters: defaultHyperparameters(model.model.modelId) })
              }
              filterModel={supportsFineTuning}
              choosesInference={false}
            />
          </FormField>
          <CustomModelFields
            {...common}
            label="Fine-tuned model name"
            description="Enter a name to identify the new fine-tuned model."
          />
        </SpaceBetween>
      </Container>
      <HyperparametersFields
        modelId={values.model?.model.modelId ?? null}
        values={values.hyperParameters}
        errors={errors?.hyperParameters ?? null}
        onChange={(hyperParameters) => change({ hyperParameters })}
      />
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Input data" />}
            description="Choose a file in the S3 location. The files you choose must be in the dataset format that the model needs for training."
          >
            Input data
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField stretch label="S3 location" errorText={errors?.trainingDataS3Uri}>
            <S3LocationField
              value={values.trainingDataS3Uri}
              onChange={(trainingDataS3Uri) => change({ trainingDataS3Uri })}
              ariaLabel="Training data S3 location"
              placeholder={DATA_PLACEHOLDER}
              invalid={Boolean(errors?.trainingDataS3Uri)}
            />
          </FormField>
          {values.model && (
            <FormField
              stretch
              label="Validation dataset S3 location (optional)"
              errorText={errors?.validationDataS3Uri}
            >
              <S3LocationField
                value={values.validationDataS3Uri}
                onChange={(validationDataS3Uri) => change({ validationDataS3Uri })}
                ariaLabel="Validation dataset S3 location"
                placeholder={DATA_PLACEHOLDER}
                invalid={Boolean(errors?.validationDataS3Uri)}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <OutputDataContainer
        {...common}
        title="Output data"
        description="Choose S3 location to store validation results, metrics, logs, and training data."
      />
      <VpcSettings value={values.vpc} errors={errors} onChange={(vpc) => change({ vpc })} />
      <ServiceAccessContainer {...common} />
    </JobForm>
  );
}
