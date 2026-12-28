import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { useState } from 'react';

import { isS3Uri } from '../../../components/s3-location';
import { OutputLocationField, type OutputLocationFieldProps } from './OutputLocationField';

/**
 * The console's "Custom S3 bucket". It is not optional here: the console makes a bucket of its own
 * when none is chosen. The section stays open while the location is missing or refused.
 */
export function JobLocationSection(props: OutputLocationFieldProps) {
  const isSelected = isS3Uri(props.value) && props.errorText === undefined;
  const [isExpanded, setIsExpanded] = useState(!isSelected);

  return (
    <ExpandableSection
      variant="footer"
      headerText="Custom S3 bucket"
      headerDescription={isSelected ? 'Bucket selected' : undefined}
      expanded={isExpanded || props.errorText !== undefined}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      <OutputLocationField {...props} />
    </ExpandableSection>
  );
}
