import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { KmsKeyField } from '../../../../components/KmsKeyField';
import { S3LocationField } from '../../components/S3LocationField';
import { DATA_SOURCE_NAME_CONSTRAINT, formatDataDeletionPolicy } from '../knowledge-bases-format';
import type { DataDeletionPolicy } from '../knowledge-bases-types';
import { ChunkingFields } from './ChunkingFields';
import type { DataSourceDraft, DataSourceErrors } from './data-source-form';
import { ParserFields } from './ParserFields';

const KEY_LABEL = 'KMS Key for transient data storage';
const POLICY_LABEL = 'Data deletion policy';
const DEFAULT_KEY = 'default';
const OWN_KEY = 'own';

const POLICY_OPTIONS = (['DELETE', 'RETAIN'] as const).map((value) => ({
  value,
  label: formatDataDeletionPolicy(value),
}));

interface VectorDataSourceFieldsProps {
  value: DataSourceDraft;
  /** Null until the first submit. */
  errors: DataSourceErrors | null;
  onChange: (changes: Partial<DataSourceDraft>) => void;
}

/** The data source of a Knowledge Base with a vector store. */
export function VectorDataSourceFields({ value, errors, onChange }: VectorDataSourceFieldsProps) {
  const isS3 = value.type === 'S3';
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Provide details to connect Amazon Bedrock to your ${isS3 ? 'S3' : 'custom'} data source.`}
        >
          Data source: {value.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Data source name"
          constraintText={DATA_SOURCE_NAME_CONSTRAINT}
          errorText={errors?.name}
        >
          <Input
            value={value.name}
            placeholder="Enter name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        {isS3 && (
          <FormField
            label="S3 URI"
            info={<InfoLink topic="S3 URI" />}
            description="Enter the S3 bucket location containing your source files. To enhance search relevance and filtering capabilities, you can include metadata by adding a .metadata.json file for each source file."
            errorText={errors?.s3Uri}
          >
            <S3LocationField
              value={value.s3Uri}
              ariaLabel="S3 URI"
              placeholder="s3://bucket-name/prefix/object"
              invalid={Boolean(errors?.s3Uri)}
              onChange={(s3Uri) => onChange({ s3Uri })}
            />
          </FormField>
        )}
        <ParserFields value={value} errors={errors} onChange={onChange} />
        <ChunkingFields
          value={value.chunking}
          errors={errors?.chunking}
          onChange={(chunking) => onChange({ chunking })}
        />
        <ExpandableSection
          defaultExpanded
          headerText={
            <>
              Advanced settings - <i>optional</i>
            </>
          }
        >
          <SpaceBetween size="m">
            <FormField
              label={KEY_LABEL}
              description="In the process of converting your data into embeddings, Bedrock encrypts your transient data with a key that AWS owns and manages for you, by default. To choose a different key, customize your encryption settings."
            >
              <RadioGroup
                ariaLabel={KEY_LABEL}
                value={value.usesOwnKey ? OWN_KEY : DEFAULT_KEY}
                items={[
                  { value: DEFAULT_KEY, label: 'Use default KMS Key' },
                  {
                    value: OWN_KEY,
                    label: 'Customize encryption settings (Advanced)',
                    description: 'To choose a different key, customize your encryption settings.',
                  },
                ]}
                onChange={({ detail }) => onChange({ usesOwnKey: detail.value === OWN_KEY })}
              />
            </FormField>
            {value.usesOwnKey && (
              <KmsKeyField
                description="Choose a key or enter its ARN."
                value={value.kmsKeyArn}
                errorText={errors?.kmsKeyArn}
                onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
              />
            )}
            <FormField
              label={POLICY_LABEL}
              info={<InfoLink topic={POLICY_LABEL} />}
              description="By default, the vector store data will be deleted when the data source is deleted. Otherwise, you can choose to retain vector store data."
            >
              <Select
                selectedOption={
                  POLICY_OPTIONS.find((option) => option.value === value.dataDeletionPolicy) ?? null
                }
                options={POLICY_OPTIONS}
                onChange={({ detail }) =>
                  onChange({
                    dataDeletionPolicy: detail.selectedOption.value as DataDeletionPolicy,
                  })
                }
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
