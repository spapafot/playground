import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { TagsEditor } from '../../../components/TagsEditor';
import { MAX_TAG_COUNT } from '../../../utils/tags';
import type { EditorValues } from './editor-values';

const TRACING_LABEL = 'Enable X-Ray tracing';
const VERSION_LABEL = 'Publish version on creation';
const ENCRYPTION_LABEL = 'Encrypt with customer managed key';

function tagLimitText(remainingTags: number): string {
  return remainingTags === MAX_TAG_COUNT
    ? `You can add up to ${MAX_TAG_COUNT} tags.`
    : `You can add up to ${remainingTags} more tag${remainingTags === 1 ? '' : 's'}.`;
}

interface AdditionalConfigurationProps {
  values: EditorValues;
  onChange: (changes: Partial<EditorValues>) => void;
  /** Tags and the first version belong to the creation. */
  isNew: boolean;
  kmsKeyError?: string;
  tagErrors: ReadonlyArray<string | null>;
}

export function AdditionalConfiguration({
  values,
  onChange,
  isNew,
  kmsKeyError,
  tagErrors,
}: AdditionalConfigurationProps) {
  const [isExpanded, setIsExpanded] = useState(values.usesCustomerKey);
  // A save that finds something to correct in here opens the section
  const hasErrors = kmsKeyError !== undefined || tagErrors.some(Boolean);
  if (hasErrors && !isExpanded) setIsExpanded(true);
  return (
    <ExpandableSection
      expanded={isExpanded}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
      variant="container"
      headerText="Additional configuration"
      headerDescription={isNew ? 'Tracing, Versioning, Encryption, Tags' : 'Tracing, Encryption'}
    >
      <SpaceBetween size="l">
        <SpaceBetween direction="horizontal" size="xs">
          <Checkbox
            checked={values.isTracingEnabled}
            description="Step Functions will send traces to AWS X-Ray for state machine executions, even when a trace ID is not passed by an upstream service."
            onChange={({ detail }) => onChange({ isTracingEnabled: detail.checked })}
          >
            {TRACING_LABEL}
          </Checkbox>
          <InfoLink topic="Enable X-Ray tracing" />
        </SpaceBetween>
        {isNew && (
          <SpaceBetween direction="horizontal" size="xs">
            <Checkbox
              checked={values.publishesVersion}
              description="Automatically publish a state machine version after creating your state machine. Helpful if you plan to use versions and aliases with your state machine."
              onChange={({ detail }) => onChange({ publishesVersion: detail.checked })}
            >
              {VERSION_LABEL}
            </Checkbox>
            <InfoLink topic="Publish version on creation" />
          </SpaceBetween>
        )}
        <SpaceBetween direction="horizontal" size="xs">
          <Checkbox
            checked={values.usesCustomerKey}
            description="You provide a key that you manage directly to encrypt your data."
            onChange={({ detail }) => onChange({ usesCustomerKey: detail.checked })}
          >
            {ENCRYPTION_LABEL}
          </Checkbox>
          <InfoLink topic="Encrypt with customer managed key" />
        </SpaceBetween>
        {values.usesCustomerKey && (
          <KmsKeyField
            value={values.kmsKeyId}
            errorText={kmsKeyError}
            onChange={(kmsKeyId) => onChange({ kmsKeyId })}
          />
        )}
        {isNew && (
          <SpaceBetween size="s">
            <Header
              variant="h3"
              description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
            >
              Tags
            </Header>
            <TagsEditor
              tags={values.tags}
              keyErrors={tagErrors}
              additionalInfo={tagLimitText}
              onChange={(tags) => onChange({ tags })}
            />
          </SpaceBetween>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
