import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import { type FormEvent, useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications } from '../../../../shell/notifications';
import { useSaveDataRetention } from '../customization-queries';
import type { DataRetentionMode } from '../customization-types';
import { DATA_RETENTION_MODES } from './data-retention-modes';

const DOCS_URL = 'https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html';

/** The account's one setting: the mode that the user picks wins over a change made elsewhere. */
export function DataRetentionForm({ storedMode }: { storedMode: string | null }) {
  const { notify } = useNotifications();
  const saveMode = useSaveDataRetention();
  // Null while the user has not picked another mode
  const [pickedMode, setPickedMode] = useState<DataRetentionMode | null>(null);
  const shownMode = pickedMode ?? storedMode;

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (pickedMode === null || pickedMode === storedMode) return;
    try {
      await saveMode.mutateAsync(pickedMode);
    } catch {
      // The form shows the error of the mutation
      return;
    }
    setPickedMode(null);
    notify({ type: 'success', content: 'Data retention settings saved.' });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form errorText={saveMode.error?.message}>
        <Container
          header={
            <Header
              variant="h2"
              info={
                <Link
                  variant="info"
                  external
                  href={DOCS_URL}
                  ariaLabel="Learn more: Data retention"
                >
                  Learn more
                </Link>
              }
              description="Controls whether Amazon Bedrock retains data from inference requests for this account."
              actions={
                <DoubleClickGuard>
                  <Button
                    variant="primary"
                    disabled={pickedMode === null || pickedMode === storedMode}
                    loading={saveMode.isPending}
                  >
                    Save
                  </Button>
                </DoubleClickGuard>
              }
            >
              Data retention
            </Header>
          }
        >
          <FormField
            label="Account data retention mode"
            constraintText="The emulator only stores this setting: a request gets the same answer in every mode."
          >
            <Select
              selectedOption={
                DATA_RETENTION_MODES.find((mode) => mode.value === shownMode) ??
                (shownMode ? { value: shownMode, label: shownMode } : null)
              }
              onChange={({ detail }) =>
                setPickedMode(detail.selectedOption.value as DataRetentionMode)
              }
              options={DATA_RETENTION_MODES}
              triggerVariant="option"
              disabled={saveMode.isPending}
              placeholder="Choose a mode"
            />
          </FormField>
        </Container>
      </Form>
    </form>
  );
}
