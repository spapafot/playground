import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { S3LocationField } from '../../../components/S3LocationField';
import { EnvironmentEditor } from '../components/EnvironmentEditor';
import type { ImageErrors, ImageSettingsDraft } from './image-form';
import { useBaseImages } from './microvms-api';
import { NetworkField } from './NetworkField';

const LATEST_VERSION: SelectProps.Option = { value: '', label: 'Latest version' };

interface FieldsProps {
  value: ImageSettingsDraft;
  errors: ImageErrors;
  onChange: (changes: Partial<ImageSettingsDraft>) => void;
}

/** The base image and code of an image version. */
export function ImageCodeFields({ value, errors, onChange }: FieldsProps) {
  const baseImages = useBaseImages();
  const imageOptions = (baseImages.data ?? []).map((image) => ({
    value: image.arn,
    label: image.name,
    description: 'AWS managed',
  }));
  const chosenImage = baseImages.data?.find((image) => image.arn === value.baseImageArn);
  const versionOptions: SelectProps.Option[] = [
    LATEST_VERSION,
    ...(chosenImage?.versions ?? []).map((version) => ({
      value: version.version,
      label: `Version ${version.version}`,
      description: version.architectures.join(', '),
      tags: version.status === 'AVAILABLE' ? undefined : [version.status],
    })),
  ];
  return (
    <SpaceBetween size="l">
      <FormField label="Description - optional">
        <Input
          value={value.description}
          ariaLabel="Description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField label="Base image" errorText={errors.baseImageArn}>
        <Select
          ariaLabel="Base image"
          placeholder="Choose a base image"
          statusType={baseImages.isPending ? 'loading' : 'finished'}
          selectedOption={
            imageOptions.find((option) => option.value === value.baseImageArn) ?? null
          }
          options={imageOptions}
          invalid={errors.baseImageArn !== undefined}
          onChange={({ detail }) =>
            onChange({ baseImageArn: detail.selectedOption.value ?? '', baseImageVersion: '' })
          }
        />
      </FormField>
      <FormField label="Base image version">
        <Select
          ariaLabel="Base image version"
          disabled={!chosenImage}
          selectedOption={
            versionOptions.find((option) => option.value === value.baseImageVersion) ??
            LATEST_VERSION
          }
          options={versionOptions}
          onChange={({ detail }) =>
            onChange({ baseImageVersion: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
      <FormField
        label="Code location"
        description="A .zip file in Amazon S3 with a Dockerfile that builds on the base image."
        errorText={errors.codeUri}
      >
        <S3LocationField
          serviceId="lambda"
          value={value.codeUri}
          ariaLabel="Code location"
          placeholder="s3://bucket/app.zip"
          invalid={errors.codeUri !== undefined}
          onChange={(codeUri) => onChange({ codeUri })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** Environment variables, memory, capabilities and encryption of an image version. */
export function ImageConfigurationFields({ value, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration</Header>}>
        <SpaceBetween size="l">
          <FormField label="Environment variables" errorText={errors.environment}>
            <EnvironmentEditor
              rows={value.environment}
              onChange={(environment) => onChange({ environment })}
            />
          </FormField>
          <FormField
            label="Minimum memory - optional"
            description="The memory, in MiB, that each MicroVM of this image gets at least."
            errorText={errors.minimumMemoryInMiB}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={value.minimumMemoryInMiB}
              ariaLabel="Minimum memory"
              onChange={({ detail }) => onChange({ minimumMemoryInMiB: detail.value })}
            />
          </FormField>
          <NetworkField
            value={value.networkConnectorArn}
            description="Where the image's MicroVMs send outbound traffic while it builds."
            onChange={(networkConnectorArn) => onChange({ networkConnectorArn })}
          />
          <Checkbox
            checked={value.allOsCapabilities}
            description="Grants the MicroVM's processes every Linux capability."
            onChange={({ detail }) => onChange({ allOsCapabilities: detail.checked })}
          >
            Additional OS capabilities
          </Checkbox>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Encryption</Header>}>
        <SpaceBetween size="l">
          <Checkbox
            checked={value.usesKmsKey}
            onChange={({ detail }) => onChange({ usesKmsKey: detail.checked })}
          >
            Use a customer managed key
          </Checkbox>
          {value.usesKmsKey && (
            <KmsKeyField
              value={value.kmsKeyArn}
              errorText={errors.kmsKeyArn}
              onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
            />
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
