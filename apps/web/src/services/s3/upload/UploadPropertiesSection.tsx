import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { validateTags } from '../../../utils/tags';
import {
  ENCRYPTION_DESCRIPTION,
  ObjectEncryptionFields,
} from '../encryption/ObjectEncryptionFields';
import { MetadataEditor } from '../metadata/MetadataEditor';
import { MAX_OBJECT_TAGS, OBJECT_TAGS_DESCRIPTION } from '../object-tags';
import { StorageClassTable } from '../storage-class/StorageClassTable';
import type { UploadItem } from './upload-items';
import {
  CHECKSUM_FUNCTIONS,
  CHECKSUM_VALUE_CONSTRAINT,
  type ChecksumFunction,
  getChecksumValueError,
  RECOMMENDED_CHECKSUM,
  type UploadSettingsDraft,
} from './upload-settings';
import type { UploadSectionProps } from './UploadPermissionsSection';

const CHECKSUM_OPTIONS = CHECKSUM_FUNCTIONS.map((name) => ({
  value: name,
  label: name === RECOMMENDED_CHECKSUM ? `${name} (recommended)` : name,
}));

function Optional({ children }: { children: ReactNode }) {
  return (
    <>
      {children} - <i>optional</i>
    </>
  );
}

interface ChecksumFieldsProps {
  draft: UploadSettingsDraft;
  onChange: (change: Partial<UploadSettingsDraft>) => void;
  valueError: string | undefined;
}

function ChecksumFields({ draft, onChange, valueError }: ChecksumFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Checksum function"
        description={
          'Checksum functions are used to calculate the checksum value. For objects smaller than ' +
          '16 MB, only the full object checksum type is supported, for all checksum algorithms.'
        }
      >
        <Select
          options={CHECKSUM_OPTIONS}
          selectedOption={
            CHECKSUM_OPTIONS.find(({ value }) => value === draft.checksumFunction) ?? null
          }
          onChange={({ detail }) =>
            onChange({ checksumFunction: detail.selectedOption.value as ChecksumFunction })
          }
        />
      </FormField>
      <FormField
        label={<Optional>Precalculated value</Optional>}
        description={
          'When you provide a precalculated value for a single object, S3 compares it to the ' +
          "value it calculates using the selected checksum algorithm. If the values don't match, " +
          'the upload will fail.'
        }
        constraintText={CHECKSUM_VALUE_CONSTRAINT}
        errorText={valueError}
      >
        <Input
          value={draft.precalculatedValue}
          placeholder="Enter value"
          ariaLabel="Precalculated value"
          onChange={({ detail }) => onChange({ precalculatedValue: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface UploadPropertiesSectionProps extends UploadSectionProps {
  items: UploadItem[];
  /**
   * The console sets the properties of directory bucket objects itself: only checksums and
   * metadata can be chosen.
   */
  isDirectoryBucket: boolean;
}

/** "Properties" of the Upload page: everything S3 stores with the objects. */
export function UploadPropertiesSection({
  items,
  draft,
  onChange,
  isExpanded,
  onExpandedChange,
  showErrors,
  isDirectoryBucket,
}: UploadPropertiesSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headerText="Properties"
      headerDescription={
        isDirectoryBucket
          ? 'Specify checksums and metadata.'
          : 'Specify storage class, encryption settings, tags, and more.'
      }
      expanded={isExpanded}
      onChange={({ detail }) => onExpandedChange(detail.expanded)}
    >
      <SpaceBetween size="l">
        {!isDirectoryBucket && (
          <StorageClassTable
            value={draft.storageClass}
            onChange={(storageClass) => onChange({ storageClass })}
          />
        )}
        {!isDirectoryBucket && (
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Server-side encryption" />}
                description={ENCRYPTION_DESCRIPTION}
              >
                Server-side encryption
              </Header>
            }
          >
            <ObjectEncryptionFields
              value={draft.encryption}
              onChange={(encryption) => onChange({ encryption })}
              purpose="upload"
              showErrors={showErrors}
            />
          </Container>
        )}
        <Container
          header={
            <Header
              variant="h2"
              description="Checksums are used for data integrity verification of new objects."
            >
              Checksums
            </Header>
          }
        >
          <ChecksumFields
            draft={draft}
            onChange={onChange}
            valueError={showErrors ? getChecksumValueError(draft, items) : undefined}
          />
        </Container>
        {!isDirectoryBucket && (
          <Container
            header={
              <Header variant="h2" description={OBJECT_TAGS_DESCRIPTION}>
                <Optional>Tags</Optional>
              </Header>
            }
          >
            <TagsEditor
              tags={draft.tags}
              onChange={(tags) => onChange({ tags })}
              keyErrors={showErrors ? validateTags(draft.tags) : undefined}
              maxTags={MAX_OBJECT_TAGS}
              addButtonText="Add tag"
              empty="No tags associated with this resource."
            />
          </Container>
        )}
        <Container
          header={
            <Header
              variant="h2"
              description="Metadata is optional information provided as a name-value (key-value) pair."
            >
              <Optional>Metadata</Optional>
            </Header>
          }
        >
          <MetadataEditor
            metadata={draft.metadata}
            onChange={(metadata) => onChange({ metadata })}
            showErrors={showErrors}
          />
        </Container>
      </SpaceBetween>
    </ExpandableSection>
  );
}
