import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { useModelOptions } from '../../bedrock-queries';
import type { ModelSelection } from '../../components/model-selection';
import { ModelSelectField } from '../../components/ModelSelectField';
import {
  type DistillationFormErrors,
  type DistillationFormValues,
  isTeacher,
  studentsOf,
} from '../custom-models/distillation-form';

const TITLE = 'Teacher model - Student model details';

interface TeacherStudentContainerProps {
  values: DistillationFormValues;
  errors: DistillationFormErrors | null;
  onChange: (changes: Partial<DistillationFormValues>) => void;
}

export function TeacherStudentContainer({
  values,
  errors,
  onChange,
}: TeacherStudentContainerProps) {
  const { data } = useModelOptions();
  const models = data?.models ?? [];
  const options = studentsOf(values.teacher, models).map(({ modelId, modelName }) => ({
    value: modelId,
    label: modelName,
  }));

  function chooseTeacher(teacher: ModelSelection): void {
    // A student stays only when the new teacher can train it
    const keepsStudent = studentsOf(teacher, models).some(
      ({ modelId }) => modelId === values.studentModelId,
    );
    onChange({ teacher, studentModelId: keepsStudent ? values.studentModelId : null });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={TITLE} />}
          description="Select a teacher model, then choose a compatible student model from the available options."
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Teacher model"
          description="Select a teacher model for generating synthetic data to fine tune a student model."
          errorText={errors?.teacher}
        >
          <ModelSelectField
            value={values.teacher}
            onChange={chooseTeacher}
            filterModel={isTeacher}
            selectText="Select Teacher Model"
          />
        </FormField>
        <div>
          <Box variant="h3">Student model</Box>
          <Box color="text-body-secondary">
            Select a student model that will be fine tuned by your teacher model.
          </Box>
        </div>
        {values.teacher ? (
          <FormField label="Select a student model" errorText={errors?.studentModelId}>
            <Select
              selectedOption={options.find(({ value }) => value === values.studentModelId) ?? null}
              options={options}
              placeholder="Select an option"
              onChange={({ detail }) =>
                onChange({ studentModelId: detail.selectedOption.value ?? null })
              }
            />
          </FormField>
        ) : (
          <Alert type="info" header="No teacher model selected">
            First choose a teacher model above, then you can select the student model from the same
            family as the teacher.
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}
