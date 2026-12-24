import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { InfoLink } from '../../../../components/InfoLink';
import { ReservedTags } from '../../../../components/ReservedTags';
import { TagsEditor } from '../../../../components/TagsEditor';
import { TagsTable } from '../../../../components/TagsTable';
import { useNotifications } from '../../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../../utils/tags';
import { changesSince } from '../../changes-since';
import { ActiveStatus } from '../ActiveStatus';
import { BASIC_FLOW_DESCRIPTION, BasicFlowField } from '../create/PropertiesStep';
import { NAME_CONSTRAINT, validateIdentityPoolName } from '../identity-pool-name';
import type { IdentityPoolDetail } from '../identity-pool-types';
import { useSetIdentityPoolTags, useUpdateIdentityPool } from '../identity-pools-queries';
import { OpenedPoolDialog } from './OpenedPoolDialog';

interface ModalProps {
  pool: IdentityPoolDetail;
  onDismiss: () => void;
}

function RenameModal({ pool, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const update = useUpdateIdentityPool(pool.id);
  const [name, setName] = useState(pool.name);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  function save(): void {
    setHasSubmitted(true);
    if (validateIdentityPoolName(name)) return;
    const changes = changesSince({ name: pool.name }, { name: name.trim() });
    if (!changes) {
      onDismiss();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Identity pool renamed to ${name.trim()}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit identity pool name"
      saving={update.isPending}
      error={dialogFailure(update.error, 'Failed to rename identity pool')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Name"
        constraintText={NAME_CONSTRAINT}
        errorText={hasSubmitted ? validateIdentityPoolName(name) : undefined}
      >
        <Input
          value={name}
          placeholder="Enter a name"
          onChange={({ detail }) => setName(detail.value)}
        />
      </FormField>
    </FormModal>
  );
}

function BasicFlowModal({ pool, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const update = useUpdateIdentityPool(pool.id);
  const [allowClassicFlow, setAllowClassicFlow] = useState(pool.allowClassicFlow);

  function save(): void {
    const changes = changesSince({ allowClassicFlow: pool.allowClassicFlow }, { allowClassicFlow });
    if (!changes) {
      onDismiss();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Basic (classic) authentication updated.' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit basic (classic) authentication"
      saving={update.isPending}
      error={dialogFailure(update.error, 'Failed to update basic (classic) authentication')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <BasicFlowField checked={allowClassicFlow} onChange={setAllowClassicFlow} />
    </FormModal>
  );
}

function TagsModal({ pool, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const setPoolTags = useSetIdentityPoolTags(pool.id);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(pool.tags)));
  const [hasSubmitted, setHasSubmitted] = useState(false);

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    const editedTags = toTagMap(tags);
    if (!changesSince({ tags: editableTags(pool.tags) }, { tags: editedTags })) {
      onDismiss();
      return;
    }
    setPoolTags.mutate(
      { tags: editedTags, loaded: pool.tags },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Tags for identity pool ${pool.name} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={setPoolTags.isPending}
      error={dialogFailure(setPoolTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={pool.tags} />
        <TagsEditor
          tags={tags}
          keyErrors={hasSubmitted ? validateTags(tags) : []}
          onChange={setTags}
        />
      </SpaceBetween>
    </FormModal>
  );
}

const DIALOGS = {
  name: { header: 'Edit identity pool name', Form: RenameModal },
  basicFlow: { header: 'Edit basic (classic) authentication', Form: BasicFlowModal },
  tags: { header: 'Manage tags', Form: TagsModal },
};

export function PropertiesTab({ pool }: { pool: IdentityPoolDetail }) {
  const [openDialog, setOpenDialog] = useState<keyof typeof DIALOGS | null>(null);
  const dialog = openDialog && DIALOGS[openDialog];

  return (
    <>
      <SpaceBetween size="l">
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Button ariaLabel="Edit identity pool name" onClick={() => setOpenDialog('name')}>
                  Edit
                </Button>
              }
            >
              Identity pool name
            </Header>
          }
        >
          <KeyValuePairs items={[{ label: 'Name', value: pool.name }]} />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Basic (classic) authentication" />}
              description={BASIC_FLOW_DESCRIPTION}
              actions={
                <Button
                  ariaLabel="Edit basic (classic) authentication"
                  onClick={() => setOpenDialog('basicFlow')}
                >
                  Edit
                </Button>
              }
            >
              Basic (classic) authentication
            </Header>
          }
        >
          <KeyValuePairs
            items={[
              {
                label: 'Basic authentication',
                value: <ActiveStatus isActive={pool.allowClassicFlow} />,
              },
            ]}
          />
        </Container>
        <TagsTable
          tags={pool.tags}
          emptyDescription="This identity pool does not have any tags."
          actions={<Button onClick={() => setOpenDialog('tags')}>Manage tags</Button>}
        />
      </SpaceBetween>
      {dialog && (
        <OpenedPoolDialog id={pool.id} header={dialog.header} onDismiss={() => setOpenDialog(null)}>
          {(openedPool) => <dialog.Form pool={openedPool} onDismiss={() => setOpenDialog(null)} />}
        </OpenedPoolDialog>
      )}
    </>
  );
}
