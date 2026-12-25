import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  describeSettings,
  hasErrors,
  toEgressSettings,
  toSettings,
  toSettingsDraft,
  validateSettings,
  type ConnectorSettingsDraft,
} from './connector-form';
import { ConnectorSettingsFields } from './ConnectorSettingsFields';
import {
  connectorKey,
  useNetworkConnector,
  useUpdateNetworkConnector,
  type NetworkConnectorDetail,
} from './network-connectors-api';

function EditConnectorForm({ connector }: { connector: NetworkConnectorDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConnector = useUpdateNetworkConnector(connector.name);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(connectorKey(connector.name), connector);
  const [draft, setDraft] = useState(() => toSettingsDraft(connector));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateSettings(draft);
  const backPath = lambdaPaths.networkConnector(connector.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    const changes = changedFields(toSettings(toSettingsDraft(loaded)), toSettings(draft));
    if (Object.keys(changes).length === 0) {
      navigate(backPath);
      return;
    }
    const input = { ...changes, loaded: toEgressSettings(loaded) };
    updateConnector.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The network connector ${connector.name} was updated to a new version.`,
        });
        navigate(backPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to update the network connector');
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" description="Saving creates a new version of the connector.">
            Edit {connector.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateConnector.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Network connector settings</Header>}>
            <ConnectorSettingsFields
              value={draft}
              errors={isSubmitted ? errors : {}}
              onChange={(changes: Partial<ConnectorSettingsDraft>) =>
                setDraft((current) => ({ ...current, ...changes }))
              }
            />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting={`The settings of ${connector.name}`}>
              It now uses {describeSettings(loaded)}. Saving again replaces that with the settings
              above.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditNetworkConnectorPage() {
  const { connector: name = '' } = useParams();
  const query = useNetworkConnector(name);
  return (
    <FormQueryState
      query={query}
      resourceLabel="network connector"
      notFound={{
        name: name,
        backHref: lambdaPaths.networkConnectors,
        backText: 'Go to Network connectors',
      }}
    >
      {(connector) => <EditConnectorForm connector={connector} />}
    </FormQueryState>
  );
}
