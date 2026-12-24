import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { serviceRoleError, suggestRoleName } from '../../../components/service-role';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { toTagMap } from '../../../utils/tags';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { useTagDrafts } from '../shared/use-tag-drafts';
import {
  GRANTS_ROLE_SERVICE_ID,
  useCreateAccessGrantsInstance,
  useDeleteAccessGrant,
  useDeleteAccessGrantsInstance,
  useDeregisterLocation,
  useSetLocationRole,
} from './access-grants-queries';
import { GRANTS_PRINCIPAL, GRANTS_ROLE_NAME_PREFIX } from './access-grants-role';
import type { AccessGrant, AccessGrantsLocation } from './access-grants-types';

/** IDs are long, so the dialogs ask for this word. */
const CONFIRMATION_TEXT = 'confirm';

interface ModalProps {
  onDismiss: () => void;
}

export function CreateInstanceModal({ onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const createInstance = useCreateAccessGrantsInstance();
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);

  function create(): void {
    setIsSubmitted(true);
    if (tagDrafts.hasErrors) return;
    createInstance.mutate(toTagMap(tagDrafts.tags), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully created S3 Access Grants instance.' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Create S3 Access Grants instance"
      saveLabel="Create instance"
      error={saveFailure(createInstance.error, 'Failed to create S3 Access Grants instance')}
      saving={createInstance.isPending}
      onSave={create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <span>
          An account has one instance in each Region. It holds the locations and the grants.
        </span>
        <TagsEditor
          tags={tagDrafts.tags}
          keyErrors={tagDrafts.shownErrors}
          onChange={tagDrafts.setTags}
        />
      </SpaceBetween>
    </FormModal>
  );
}

export function DeleteInstanceModal({ onDismiss }: ModalProps) {
  const deleteInstance = useDeleteAccessGrantsInstance();

  return (
    <DeleteResourceModal
      resourceType="S3 Access Grants instance"
      resourceName={CONFIRMATION_TEXT}
      successMessage="Successfully deleted S3 Access Grants instance."
      mutation={deleteInstance}
      input={undefined}
      onDismiss={onDismiss}
    >
      Delete every grant and deregister every location first. Deleting the instance can&apos;t be
      undone.
    </DeleteResourceModal>
  );
}

export function EditLocationRoleModal({
  location,
  onDismiss,
}: ModalProps & { location: AccessGrantsLocation }) {
  const { notify } = useNotifications();
  const setLocationRole = useSetLocationRole(location.id);
  const [defaultRoleName] = useState(() => suggestRoleName(GRANTS_ROLE_NAME_PREFIX));
  const [openedRoleArn] = useState(location.roleArn);
  const [role, setRole] = useState<Parameters<typeof serviceRoleError>[0]>({
    mode: 'existing',
    roleArn: openedRoleArn,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const roleError = serviceRoleError(role);

  function save(): void {
    setIsSubmitted(true);
    if (roleError) return;
    if (role.mode === 'existing' && role.roleArn === openedRoleArn) {
      onDismiss();
      return;
    }
    setLocationRole.mutate(role, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully edited location "${location.scope}"` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit IAM role"
      error={saveFailure(setLocationRole.error, 'Failed to edit location')}
      saving={setLocationRole.isPending}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <span>S3 Access Grants assumes this role for requests to {location.scope}.</span>
        <ServiceRoleField
          value={role}
          onChange={setRole}
          defaultRoleName={defaultRoleName}
          errorText={isSubmitted ? roleError : undefined}
          serviceId={GRANTS_ROLE_SERVICE_ID}
          servicePrincipal={GRANTS_PRINCIPAL}
        />
      </SpaceBetween>
    </FormModal>
  );
}

export function DeregisterLocationModal({
  location,
  onDismiss,
}: ModalProps & { location: Pick<AccessGrantsLocation, 'id' | 'scope'> }) {
  const deregisterLocation = useDeregisterLocation();

  return (
    <DeleteResourceModal
      resourceType="location"
      verb="Deregister"
      resourceName={CONFIRMATION_TEXT}
      successMessage={`Successfully deregistered location "${location.scope}"`}
      mutation={deregisterLocation}
      input={location.id}
      onDismiss={onDismiss}
    >
      Delete every grant of {location.scope} first. The bucket and its objects stay as they are.
    </DeleteResourceModal>
  );
}

export function DeleteGrantModal({
  grant,
  onDismiss,
}: ModalProps & { grant: Pick<AccessGrant, 'id' | 'scope'> }) {
  const deleteGrant = useDeleteAccessGrant();

  return (
    <DeleteResourceModal
      resourceType="grant"
      resourceName={CONFIRMATION_TEXT}
      successMessage={`Successfully deleted grant "${grant.id}"`}
      mutation={deleteGrant}
      input={grant.id}
      onDismiss={onDismiss}
    >
      The grantee loses the access to {grant.scope} that this grant gives.
    </DeleteResourceModal>
  );
}
