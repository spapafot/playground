import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { useState } from 'react';

import { isS3Uri } from '../../../components/s3-location';
import { OutputLocationField, type OutputLocationFieldProps } from './OutputLocationField';

/**
 * The console's "Custom S3 bucket". It is not optional here: the console makes a bucket of its own
 * when none is chosen. A missing or refused location opens the section, and it stays open while the
 * location is corrected.
 */
export function JobLocationSection(props: OutputLocationFieldProps) {
  const hasError = props.errorText !== undefined;
  const isSelected = isS3Uri(props.value) && !hasError;
  const [isExpanded, setIsExpanded] = useState(!isSelected);
  if (hasError && !isExpanded) setIsExpanded(true);

  return (
    <ExpandableSection
      variant="footer"
      headerText="Custom S3 bucket"
      headerDescription={isSelected ? 'Bucket selected' : undefined}
      expanded={isExpanded}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      <OutputLocationField {...props} />
    </ExpandableSection>
  );
}
