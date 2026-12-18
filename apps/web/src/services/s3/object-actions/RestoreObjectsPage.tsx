import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FOLDER_NOTE } from './edit-notes';
import { objectActionsApi, type RetrievalTier, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const LABELS: ObjectActionLabels = {
  title: 'Initiate restore',
  submit: 'Initiate restore',
  success: 'Successfully initiated restore.',
  succeeded: 'Successfully initiated restore',
  failed: 'Failed to initiate restore',
  error: 'Failed to initiate restore',
};
const NOTES = [
  'This action generates a temporary copy of the archived objects, which are kept in their ' +
    'storage class.',
  FOLDER_NOTE,
];
const DEFAULT_DAYS = '1';
const POSITIVE_INTEGER = /^[1-9]\d*$/;

const RETRIEVAL_TIERS: { value: RetrievalTier; label: string; description: string }[] = [
  {
    value: 'Bulk',
    label: 'Bulk retrieval',
    description:
      'Typically within 5-12 hours for Glacier Flexible Retrieval and 48 hours for Glacier Deep ' +
      'Archive.',
  },
  {
    value: 'Standard',
    label: 'Standard retrieval',
    description:
      'Typically within 3-5 hours for Glacier Flexible Retrieval and 12 hours for Glacier Deep ' +
      'Archive.',
  },
  {
    value: 'Expedited',
    label: 'Expedited retrieval',
    description:
      'Typically within 1-5 minutes when retrieving less than 250 MB. Not available for Glacier ' +
      'Deep Archive.',
  },
];

function RestoreForm({ selection }: { selection: ObjectSelection }) {
  const { bucketName, rows } = selection;
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [tier, setTier] = useState<RetrievalTier>('Standard');
  const [showErrors, setShowErrors] = useState(false);
  const areDaysValid = POSITIVE_INTEGER.test(days);

  function prepare() {
    setShowErrors(true);
    if (!areDaysValid) return null;
    return () => objectActionsApi.restore(bucketName, toActionTargets(rows), Number(days), tier);
  }

  return (
    <ObjectActionForm selection={selection} labels={LABELS} notes={NOTES} prepare={prepare}>
      <Container header={<Header variant="h2">Restore archived object settings</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Number of days that the restored copy is available"
            errorText={showErrors && !areDaysValid ? 'Enter a whole number above 0.' : undefined}
          >
            <Input
              value={days}
              type="number"
              inputMode="numeric"
              onChange={({ detail }) => setDays(detail.value)}
            />
          </FormField>
          <FormField label="Retrieval tier">
            <RadioGroup
              value={tier}
              items={RETRIEVAL_TIERS}
              onChange={({ detail }) => setTier(detail.value as RetrievalTier)}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </ObjectActionForm>
  );
}

export function RestoreObjectsPage() {
  return (
    <ObjectActionPage>{(selection) => <RestoreForm selection={selection} />}</ObjectActionPage>
  );
}
