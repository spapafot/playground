import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { JobForm } from '../../components/JobForm';
import { NoTrainingAlert } from '../components/NoTrainingAlert';
import { customizationPaths } from '../customization-paths';
import {
  CustomModelFields,
  JobConfigurationContainer,
  OutputDataContainer,
  ServiceAccessContainer,
} from '../form/CommonJobFields';
import { SyntheticDataContainer } from '../form/SyntheticDataContainer';
import { TeacherStudentContainer } from '../form/TeacherStudentContainer';
import { useCustomizationJobForm } from '../form/use-customization-job-form';
import { VpcSettings } from '../form/VpcSettings';
import {
  initialDistillationValues,
  toCreateDistillationJobInput,
  validateDistillationForm,
} from './distillation-form';

const TITLE = 'Create Distillation job';

export function CreateDistillationJobPage() {
  const { values, errors, change, create, isSubmitting, errorText } = useCustomizationJobForm({
    initialValues: initialDistillationValues,
    validate: validateDistillationForm,
    toInput: toCreateDistillationJobInput,
    jobLabel: 'Distillation job',
  });
  const common = { values, errors, onChange: change };

  return (
    <JobForm
      title={TITLE}
      infoTopic={TITLE}
      description="Create a smaller, faster and more cost-effective model for your use case. Model distillation uses synthetic data from a large foundation model (teacher) to fine tune a specialized model (student)."
      submitLabel="Create job"
      cancelHref={customizationPaths.customModels}
      isSubmitting={isSubmitting}
      errorText={errorText}
      onSubmit={create}
    >
      <NoTrainingAlert />
      <JobConfigurationContainer
        {...common}
        description="Enter a name to identify the training job necessary to distill and create a new model."
      />
      <Container header={<Header variant="h2">Distilled model details</Header>}>
        <CustomModelFields
          {...common}
          label="Distilled model name"
          description="Enter a name to identify the newly created distilled model."
        />
      </Container>
      <TeacherStudentContainer {...common} />
      <SyntheticDataContainer {...common} />
      <OutputDataContainer
        {...common}
        title="Distillation output metrics"
        description="Choose S3 location path to store the training output metrics, input data report, and sample training dataset."
      />
      <VpcSettings value={values.vpc} errors={errors} onChange={(vpc) => change({ vpc })} />
      <ServiceAccessContainer {...common} />
    </JobForm>
  );
}
