import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import type { CidrCollection, CidrLocation } from '../route53-types';
import { type LocationDraft, toLocation, validateLocation } from './cidr-form';
import { useSaveCidrLocations } from './cidr-queries';
import { CidrLocationFields } from './CidrLocationFields';

interface LocationModalProps {
  /** As it was when the dialog opened, so that a save keeps what others changed since. */
  collection: CidrCollection;
  onDismiss: () => void;
}

/** Creates a location, or changes the blocks of the one that is given. */
export function CidrLocationModal({
  collection,
  location,
  onDismiss,
}: LocationModalProps & { location: CidrLocation | null }) {
  const { notify } = useNotifications();
  const saveLocations = useSaveCidrLocations(collection.id);
  const [draft, setDraft] = useState<LocationDraft>({
    key: 0,
    name: location?.name ?? '',
    blocksText: location?.cidrBlocks.join('\n') ?? '',
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const loaded = collection.locations;
  const others = loaded.filter(({ name }) => name !== location?.name);
  const errors = validateLocation(draft, others);
  const header = location ? `Edit CIDR location ${location.name}` : 'Create CIDR location';

  function save(): void {
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    saveLocations.mutate(
      { locations: [...others, toLocation(draft)], loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `CIDR location ${draft.name} was ${location ? 'updated' : 'created'}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="medium"
      header={header}
      saveLabel={location ? 'Save changes' : 'Create CIDR location'}
      saving={saveLocations.isPending}
      error={dialogFailure(saveLocations.error, 'Failed to save CIDR location')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <CidrLocationFields
        value={draft}
        errors={hasSubmitted ? errors : {}}
        isNameFixed={location !== null}
        onChange={(change) => setDraft((current) => ({ ...current, ...change }))}
      />
    </FormModal>
  );
}

export function DeleteLocationModal({
  collection,
  location,
  onDismiss,
}: LocationModalProps & { location: CidrLocation }) {
  const { notify } = useNotifications();
  const saveLocations = useSaveCidrLocations(collection.id);
  const { name, cidrBlocks } = location;

  function remove(): void {
    const loaded = collection.locations;
    saveLocations.mutate(
      { locations: loaded.filter((other) => other.name !== name), loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `CIDR location ${name} was deleted.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Delete CIDR location"
      saveLabel="Delete"
      saving={saveLocations.isPending}
      error={dialogFailure(saveLocations.error, 'Failed to delete CIDR location')}
      onSave={remove}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <div>
          Delete the CIDR location <b>{name}</b> with its CIDR blocks ({cidrBlocks.length})?
        </div>
        <div>
          Records that use it stay, but its clients get the answer of a bigger CIDR block or of the
          default record.
        </div>
      </SpaceBetween>
    </FormModal>
  );
}
