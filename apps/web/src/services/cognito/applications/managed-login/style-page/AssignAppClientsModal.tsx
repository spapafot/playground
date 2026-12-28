import FormField from '@cloudscape-design/components/form-field';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { useAppClients, useAssignAppClients, useStyles } from '../../applications-queries';
import type { AppClientSummary, ManagedLoginStyle } from '../../applications-types';

function toOption(
  { clientId, clientName }: AppClientSummary,
  styles: readonly ManagedLoginStyle[],
): MultiselectProps.Option {
  const style = styles.find(({ appClients }) =>
    appClients.some((assigned) => assigned.clientId === clientId),
  );
  return {
    value: clientId,
    label: clientName,
    description: clientId,
    tags: style && [`Has the style ${style.name ?? style.managedLoginBrandingId}`],
  };
}

/** Built without a capture. */
export function AssignAppClientsModal({
  poolId,
  styleId,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const clients = useAppClients(poolId);
  const styles = useStyles(poolId);
  const assign = useAssignAppClients(poolId, styleId);
  const [chosen, setChosen] = useState<readonly MultiselectProps.Option[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isLoading = clients.isPending || styles.isPending;
  const loadError = clients.error ?? styles.error;
  const assigned = styles.data?.find(
    ({ managedLoginBrandingId }) => managedLoginBrandingId === styleId,
  )?.appClients;
  const options = isLoading
    ? []
    : (clients.data ?? [])
        .filter(({ clientId }) => !assigned?.some((client) => client.clientId === clientId))
        .map((client) => toOption(client, styles.data ?? []));

  function save(): void {
    setHasSubmitted(true);
    if (chosen.length === 0) return;
    assign.mutate(
      chosen.map(({ value = '' }) => value),
      {
        onSuccess: () => {
          const names = chosen.map(({ label }) => label).join(', ');
          notify({ type: 'success', content: `Style assigned to ${names}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Assign app clients"
      saveLabel="Assign"
      saving={assign.isPending}
      saveDisabled={isLoading || options.length === 0}
      onSave={save}
      onDismiss={onDismiss}
      error={dialogFailure(assign.error, 'Failed to assign the style')}
    >
      {loadError ? (
        <ResourceErrorAlert
          error={loadError}
          resourceLabel="app clients"
          onRetry={() => {
            void clients.refetch();
            void styles.refetch();
          }}
        />
      ) : (
        <FormField
          label="App clients"
          description="An app client has one style. An app client with another style moves to this one."
          errorText={hasSubmitted && chosen.length === 0 ? 'Choose an app client.' : undefined}
        >
          <Multiselect
            selectedOptions={chosen}
            options={options}
            placeholder="Choose app clients"
            statusType={isLoading ? 'loading' : 'finished'}
            loadingText="Loading app clients"
            empty="Every app client has this style."
            filteringType="auto"
            deselectAriaLabel={({ label = '' }) => `Remove ${label}`}
            onChange={({ detail }) => setChosen(detail.selectedOptions)}
          />
        </FormField>
      )}
    </FormModal>
  );
}
