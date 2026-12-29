import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { S3LocationField } from '../components/S3LocationField';
import { DataSourceNameField } from './DataSourceNameField';
import { descriptionConstraint } from './knowledge-bases-format';

const S3_TYPE = 'S3';

interface DataSourceFieldsProps {
  name: string;
  onNameChange: (name: string) => void;
  s3Uri: string;
  onS3UriChange: (s3Uri: string) => void;
  description: string;
  onDescriptionChange: (description: string) => void;
  nameError: string | null;
  s3UriError: string | null;
  descriptionError: string | null;
}

/**
 * The create form's "Data source" container. Only Amazon S3 is offered: managed KBs in the
 * emulator refuse the other types (docs/screens/bedrock-knowledge-bases.md).
 */
export function DataSourceFields({
  name,
  onNameChange,
  s3Uri,
  onS3UriChange,
  description,
  onDescriptionChange,
  nameError,
  s3UriError,
  descriptionError,
}: DataSourceFieldsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <Container
      footer={
        <ExpandableSection
          variant="footer"
          headerText={
            <>
              Additional configurations - <i>optional</i>
            </>
          }
          // An error must not stay hidden in the closed section
          expanded={isExpanded || descriptionError !== null}
          onChange={({ detail }) => setIsExpanded(detail.expanded)}
        >
          <FormField
            label="Data source description"
            constraintText={descriptionConstraint(description)}
            errorText={descriptionError}
          >
            <Textarea
              value={description}
              placeholder="Enter description"
              onChange={({ detail }) => onDescriptionChange(detail.value)}
            />
          </FormField>
        </ExpandableSection>
      }
      header={
        <Header
          variant="h2"
          description="Select the type of data source to connect to your KB. You may add additional data sources once your KB is created."
        >
          Data source
        </Header>
      }
    >
      <SpaceBetween size="l">
        <DataSourceNameField
          value={name}
          errorText={nameError ?? undefined}
          onChange={onNameChange}
        />
        <FormField label="Data source type">
          <Tiles
            value={S3_TYPE}
            ariaLabel="Data source type"
            columns={4}
            items={[{ value: S3_TYPE, label: 'Amazon S3' }]}
          />
        </FormField>
        <FormField
          label="S3 URI"
          description="Enter the S3 bucket location containing your source files. To enhance search relevance and filtering capabilities, you can include metadata by adding a .metadata.json file for each source file."
          errorText={s3UriError}
        >
          <S3LocationField
            value={s3Uri}
            onChange={onS3UriChange}
            ariaLabel="S3 URI"
            placeholder="s3://bucket-name/prefix/object"
            invalid={s3UriError !== null}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
