import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { LaunchFormMode } from './launch-draft';

/** The console cuts the AMI name at about 30 characters and offers "read more". */
const IMAGE_NAME_LIMIT = 30;

export interface SummaryValues {
  imageName: string | null;
  imageId: string | null;
  instanceType: string | null;
  firewall: string;
  storage: string;
}

interface SummaryPanelProps {
  mode: LaunchFormMode;
  values: SummaryValues;
  /** Launch only: "Number of instances". */
  count?: string;
  countError?: string;
  onCountChange?: (count: string) => void;
  submitLabel: string;
  isSubmitting: boolean;
  onCancel: () => void;
  /** Launch only: "Preview code". */
  onPreview?: () => void;
}

function SummaryItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box>{children}</Box>
    </div>
  );
}

function ImageName({ name }: { name: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (name.length <= IMAGE_NAME_LIMIT) return <>{name}</>;
  return (
    <>
      {isExpanded ? name : `${name.slice(0, IMAGE_NAME_LIMIT)}...`}{' '}
      <Link onFollow={() => setIsExpanded(!isExpanded)}>
        {isExpanded ? 'read less' : 'read more'}
      </Link>
    </>
  );
}

/** The Summary panel on the right of the launch and template forms, with the form's buttons. */
export function SummaryPanel({
  mode,
  values,
  count,
  countError,
  onCountChange,
  submitLabel,
  isSubmitting,
  onCancel,
  onPreview,
}: SummaryPanelProps) {
  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <SpaceBetween size="l">
        {mode === 'launch' && onCountChange && (
          <FormField
            label="Number of instances"
            info={<InfoLink topic="Number of instances" />}
            controlId="launch-count"
            errorText={countError}
          >
            <Input
              controlId="launch-count"
              type="number"
              inputMode="numeric"
              value={count ?? ''}
              invalid={Boolean(countError)}
              onChange={({ detail }) => onCountChange(detail.value)}
            />
          </FormField>
        )}
        <SummaryItem label="Software Image (AMI)">
          {values.imageName ? <ImageName name={values.imageName} /> : '-'}{' '}
          {values.imageId && <Box variant="small">{values.imageId}</Box>}
        </SummaryItem>
        <SummaryItem label="Virtual server type (instance type)">
          {values.instanceType ?? '-'}
        </SummaryItem>
        <SummaryItem label="Firewall (security group)">{values.firewall}</SummaryItem>
        <SummaryItem label="Storage (volumes)">{values.storage}</SummaryItem>
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" formAction="none" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" loading={isSubmitting}>
            {submitLabel}
          </Button>
        </SpaceBetween>
        {onPreview && (
          <Button formAction="none" onClick={onPreview}>
            Preview code
          </Button>
        )}
      </SpaceBetween>
    </Container>
  );
}
