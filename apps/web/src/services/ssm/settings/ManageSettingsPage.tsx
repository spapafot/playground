import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { ssmPaths } from '../ssm-paths';
import { useParameterStoreSettings, useUpdateSettings } from '../ssm-queries';
import type { ParameterStoreSettings } from '../ssm-types';
import {
  DEFAULT_TIER_NOTE,
  HIGHER_THROUGHPUT,
  STANDARD_THROUGHPUT,
  THROUGHPUT_NOTE,
} from './settings-format';

const INTELLIGENT_TIERING = 'Intelligent-Tiering';
const TIER_OPTIONS = [
  { value: 'Standard', label: 'Standard', description: 'Values of up to 4 KB, at no charge.' },
  {
    value: 'Advanced',
    label: 'Advanced',
    description: 'Values of up to 8 KB, parameter policies and more data types.',
  },
];
/** Offered only when it is stored, as the emulator never reads the setting. */
const INTELLIGENT_TIERING_OPTION = {
  value: INTELLIGENT_TIERING,
  label: INTELLIGENT_TIERING,
  description:
    'AWS chooses the tier of a parameter that an API call creates without one. The emulator makes a standard one.',
};
const HIGHER = 'higher';
const STANDARD = 'standard';

function SettingsForm({ settings }: { settings: ParameterStoreSettings }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateSettings = useUpdateSettings();
  const [values, setValues] = useState(settings);
  const settingsTab = ssmPaths.listTab('settings');

  function submit(event: FormEvent): void {
    event.preventDefault();
    const changes = changedFields(settings, values);
    if (Object.keys(changes).length === 0) {
      navigate(settingsTab);
      return;
    }
    updateSettings.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: 'The settings of Parameter Store were saved.' });
        navigate(settingsTab);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Manage settings</Header>}
        errorText={updateSettings.error?.message}
        actions={
          <FormActions
            submitLabel="Save settings"
            isSubmitting={updateSettings.isPending}
            onCancel={() => navigate(settingsTab)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Default parameter tier</Header>}>
            <FormField label="Default tier" description={DEFAULT_TIER_NOTE} stretch>
              <RadioGroup
                value={values.defaultTier}
                items={
                  settings.defaultTier === INTELLIGENT_TIERING
                    ? [...TIER_OPTIONS, INTELLIGENT_TIERING_OPTION]
                    : TIER_OPTIONS
                }
                onChange={({ detail }) => setValues({ ...values, defaultTier: detail.value })}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Parameter throughput</Header>}>
            <FormField label="Throughput limit" description={THROUGHPUT_NOTE} stretch>
              <RadioGroup
                value={values.highThroughput ? HIGHER : STANDARD}
                items={[
                  { value: STANDARD, label: STANDARD_THROUGHPUT },
                  { value: HIGHER, label: HIGHER_THROUGHPUT },
                ]}
                onChange={({ detail }) =>
                  setValues({ ...values, highThroughput: detail.value === HIGHER })
                }
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture, from the labels of the AWS guide. */
export function ManageSettingsPage() {
  const query = useParameterStoreSettings();
  const settings = freshData(query);

  if (settings) {
    return (
      <OpenedForm openedWith={settings}>
        {(opened) => <SettingsForm settings={opened} />}
      </OpenedForm>
    );
  }
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="settings"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading settings" />;
}
