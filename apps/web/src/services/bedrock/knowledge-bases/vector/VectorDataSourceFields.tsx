import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatModelSelection } from '../../components/model-selection';
import { DataDeletionPolicyField } from '../DataDeletionPolicyField';
import { DataSourceLocationField } from '../DataSourceLocationField';
import { DataSourceNameField } from '../DataSourceNameField';
import { ChunkingFields } from './ChunkingFields';
import type { DataSourceDraft, DataSourceErrors } from './data-source-form';
import { ParserFields } from './ParserFields';
import { TransientDataKeyFields } from './TransientDataKeyFields';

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
        <DataSourceNameField
          value={value.name}
          errorText={errors?.name}
          onChange={(name) => onChange({ name })}
        />
        {isS3 && (
          <DataSourceLocationField
            value={value.s3Uri}
            errorText={errors?.s3Uri}
            onChange={(s3Uri) => onChange({ s3Uri })}
          />
        )}
        <ParserFields
          value={value}
          modelName={value.parserModel && formatModelSelection(value.parserModel)}
          errors={errors}
          onChange={onChange}
          onModelChange={(parserModel) => onChange({ parserModel })}
        />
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
            <TransientDataKeyFields
              value={value}
              errorText={errors?.kmsKeyArn}
              onChange={onChange}
            />
            <DataDeletionPolicyField
              value={value.dataDeletionPolicy}
              onChange={(dataDeletionPolicy) => onChange({ dataDeletionPolicy })}
            />
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
