import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { ModelKeyField } from '../components/ModelKeyField';
import {
  type CommonJobErrors,
  type CommonJobValues,
  JOB_NAME_CONSTRAINT,
  MODEL_NAME_CONSTRAINT,
} from './common-job-form';

interface CommonJobFieldsProps {
  values: CommonJobValues;
  /** Null until the first submit. */
  errors: CommonJobErrors | null;
  onChange: (changes: Partial<CommonJobValues>) => void;
}

interface DescribedFieldsProps extends CommonJobFieldsProps {
  description: string;
}

export function JobConfigurationContainer({
  values,
  errors,
  onChange,
  description,
}: DescribedFieldsProps) {
  return (
    <Container header={<Header variant="h2">Job configuration</Header>}>
      <FormField
        stretch
        label="Job name"
        description={description}
        constraintText={JOB_NAME_CONSTRAINT}
        errorText={errors?.jobName}
      >
        <Input
          value={values.jobName}
          placeholder="Enter a name here"
          onChange={({ detail }) => onChange({ jobName: detail.value })}
        />
      </FormField>
    </Container>
  );
}

/** The name and the key of the model that the job makes. */
export function CustomModelFields({
  values,
  errors,
  onChange,
  label,
  description,
}: DescribedFieldsProps & { label: string }) {
  return (
    <SpaceBetween size="l">
      <FormField
        stretch
        label={label}
        description={description}
        constraintText={MODEL_NAME_CONSTRAINT}
        errorText={errors?.customModelName}
      >
        <Input
          value={values.customModelName}
          placeholder="Enter a name here"
          onChange={({ detail }) => onChange({ customModelName: detail.value })}
        />
      </FormField>
      <ModelKeyField
        value={values.modelKey}
        errorText={errors?.kmsKeyArn}
        onChange={(modelKey) => onChange({ modelKey })}
      />
    </SpaceBetween>
  );
}

export function OutputDataContainer({
  values,
  errors,
  onChange,
  title,
  description,
}: DescribedFieldsProps & { title: string }) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={title} />} description={description}>
          {title}
        </Header>
      }
    >
      <FormField
        stretch
        label="S3 location"
        constraintText="Browse S3 to select the S3 bucket prefix where the output will be stored."
        errorText={errors?.outputDataS3Uri}
      >
        <S3LocationField
          value={values.outputDataS3Uri}
          onChange={(outputDataS3Uri) => onChange({ outputDataS3Uri })}
          ariaLabel="Output data S3 location"
          placeholder="s3://bucket/prefix/object"
          invalid={Boolean(errors?.outputDataS3Uri)}
        />
      </FormField>
    </Container>
  );
}

export function ServiceAccessContainer({ values, errors, onChange }: CommonJobFieldsProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Service access" />}>
          Service access
        </Header>
      }
    >
      <SpaceBetween size="m">
        {/* The console says "To run batch inference" here */}
        <Box>
          To run the job, you must use a service role with permissions to access and write to S3 on
          your behalf.
        </Box>
        <ServiceRoleField
          value={values.serviceRole}
          onChange={(serviceRole) => onChange({ serviceRole })}
          defaultRoleName={values.suggestedRoleName}
          errorText={errors?.serviceRole}
        />
      </SpaceBetween>
    </Container>
  );
}
