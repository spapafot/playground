import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import type { ModificationRow } from './modify-diff';

interface ModifySummaryProps {
  title: string;
  noun: 'DB instance' | 'DB cluster';
  rows: ModificationRow[];
  /** After a refused save: says that the database changed elsewhere. */
  changedAlert: ReactNode;
  /** The resource's maintenance window, as RDS reports it. */
  maintenanceWindow: string | null;
  applyImmediately: boolean;
  onApplyImmediatelyChange: (applyImmediately: boolean) => void;
  submitLabel: string;
  isSubmitting: boolean;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: () => void;
}

/** The second step of Modify: "Summary of modifications" and "Schedule modifications". */
export function ModifySummary({
  title,
  noun,
  rows,
  changedAlert,
  maintenanceWindow,
  applyImmediately,
  onApplyImmediatelyChange,
  submitLabel,
  isSubmitting,
  onBack,
  onCancel,
  onSubmit,
}: ModifySummaryProps) {
  const resourceText = noun === 'DB instance' ? 'database instance' : 'DB cluster';
  return (
    <Form
      header={<Header variant="h1">{title}</Header>}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onBack}>Back</Button>
          <DoubleClickGuard>
            <Button
              variant="primary"
              loading={isSubmitting}
              disabled={rows.length === 0}
              onClick={onSubmit}
            >
              {submitLabel}
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        {changedAlert}
        <Table
          header={
            <Header
              variant="h2"
              description={`You are about to submit the following modifications. Only values that will change are displayed. Carefully verify your changes and choose ${submitLabel}.`}
            >
              Summary of modifications
            </Header>
          }
          items={rows}
          trackBy="attribute"
          empty={
            <Box textAlign="center" color="inherit">
              <b>No modifications</b>
              <Box variant="p" color="inherit">
                You haven&apos;t changed any value. Choose Back to make changes.
              </Box>
            </Box>
          }
          columnDefinitions={[
            { id: 'attribute', header: 'Attribute', cell: (row) => row.attribute },
            { id: 'current', header: 'Current value', cell: (row) => row.current },
            { id: 'next', header: 'New value', cell: (row) => row.next },
          ]}
        />
        <Container header={<Header variant="h2">Schedule modifications</Header>}>
          <FormField label="When to apply modifications">
            <RadioGroup
              ariaLabel="When to apply modifications"
              value={applyImmediately ? 'immediately' : 'maintenance-window'}
              items={[
                {
                  value: 'maintenance-window',
                  label: 'Apply during the next scheduled maintenance window',
                  description: `Current maintenance window: ${maintenanceWindow ?? '-'}`,
                },
                {
                  value: 'immediately',
                  label: 'Apply immediately',
                  description: `The modifications in this request and any pending modifications will be asynchronously applied as soon as possible, regardless of the maintenance window setting for this ${resourceText}.`,
                },
              ]}
              onChange={({ detail }) => onApplyImmediatelyChange(detail.value === 'immediately')}
            />
          </FormField>
        </Container>
      </SpaceBetween>
    </Form>
  );
}
