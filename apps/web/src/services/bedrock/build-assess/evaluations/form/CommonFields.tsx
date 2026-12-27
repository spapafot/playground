import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../../../components/InfoLink';
import { KmsKeyField } from '../../../../../components/KmsKeyField';
import { TagsEditor } from '../../../../../components/TagsEditor';
import { S3LocationField } from '../../../components/S3LocationField';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import {
  type CommonEvaluationErrors,
  type CommonEvaluationValues,
  JOB_NAME_CONSTRAINT,
} from './common-form';

interface CommonFieldsProps {
  values: CommonEvaluationValues;
  /** Null until the first submit. */
  errors: CommonEvaluationErrors | null;
  onChange: (changes: Partial<CommonEvaluationValues>) => void;
}

interface DetailsContainerProps extends CommonFieldsProps {
  title: string;
  maxDescriptionLength: number;
  /** The evaluator model, where a judge scores the responses. */
  children?: ReactNode;
}

export function DetailsContainer({
  values,
  errors,
  onChange,
  title,
  maxDescriptionLength,
  children,
}: DetailsContainerProps) {
  return (
    <Container
      header={<Header variant="h2">{title}</Header>}
      footer={
        <ExpandableSection variant="footer" headerText="Tags - optional" defaultExpanded>
          <TagsEditor
            tags={values.tags}
            keyErrors={errors?.tags}
            addButtonText="Add tag"
            onChange={(tags) => onChange({ tags })}
          />
        </ExpandableSection>
      }
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Evaluation name"
          description="Name must be unique within your account's AWS region."
          constraintText={JOB_NAME_CONSTRAINT}
          errorText={errors?.jobName}
        >
          <Input
            value={values.jobName}
            placeholder="Enter a name for your evaluation"
            onChange={({ detail }) => onChange({ jobName: detail.value })}
          />
        </FormField>
        <FormField
          stretch
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText={`The description can have up to ${maxDescriptionLength} characters.`}
          errorText={errors?.description}
        >
          <Textarea
            value={values.description}
            placeholder="Provide a description"
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
        {children}
      </SpaceBetween>
    </Container>
  );
}

export function KmsKeyContainer({ values, errors, onChange }: CommonFieldsProps) {
  return (
    <Container
      header={
        <Header variant="h2">
          KMS key - <i>Optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Box>
          By default your evaluation job data is encrypted with an AWS owned KMS key. If you want to
          use your own KMS key, choose the checkbox below. Then provide the AWS KMS key or ARN you
          would like to use.
        </Box>
        <Checkbox
          checked={values.usesCustomKey}
          description="To use the default key, clear this option."
          onChange={({ detail }) => onChange({ usesCustomKey: detail.checked })}
        >
          Customize encryption settings (advanced)
        </Checkbox>
        {values.usesCustomKey && (
          <KmsKeyField
            label="Choose an AWS KMS key"
            description="This key will be used for encryption instead of the default key."
            value={values.kmsKeyArn}
            errorText={errors?.kmsKeyArn}
            onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

export function RoleContainer({ values, errors, onChange }: CommonFieldsProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Amazon Bedrock IAM role - Permissions" />}>
          Amazon Bedrock IAM role - Permissions
        </Header>
      }
    >
      <SpaceBetween size="m">
        <div>
          <Box variant="h3">IAM permissions</Box>
          <Box color="text-body-secondary" fontSize="body-s">
            To access other AWS services and resources your evaluation job needs an IAM role. Choose
            a role with the right permissions for your evaluation job.
          </Box>
        </div>
        <ServiceRoleField
          value={values.serviceRole}
          onChange={(serviceRole) => onChange({ serviceRole })}
          defaultRoleName={values.suggestedRoleName}
          errorText={errors?.serviceRole ?? null}
        />
      </SpaceBetween>
    </Container>
  );
}

interface S3FieldProps {
  label: string;
  description: ReactNode;
  value: string;
  placeholder: string;
  errorText?: string;
  onChange: (value: string) => void;
}

/** An S3 location with the console's "S3 URI" and "Browse S3". */
export function S3Field({
  label,
  description,
  value,
  placeholder,
  errorText,
  onChange,
}: S3FieldProps) {
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <S3LocationField
        value={value}
        ariaLabel={`${label} S3 URI`}
        placeholder={placeholder}
        invalid={errorText !== undefined}
        onChange={onChange}
      />
    </FormField>
  );
}
