import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  useDeleteLaunchTemplate,
  useDeleteLaunchTemplateVersion,
  useSetDefaultLaunchTemplateVersion,
} from './launch-templates-queries';
import type { LaunchTemplateSummary } from './launch-templates-types';

type TemplateIdentity = Pick<LaunchTemplateSummary, 'launchTemplateId' | 'launchTemplateName'>;

interface ConfirmModalProps {
  header: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

function ConfirmModal({
  header,
  confirmLabel,
  loading,
  onConfirm,
  onDismiss,
  children,
}: ConfirmModalProps) {
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={loading} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

interface DeleteLaunchTemplateModalProps {
  template: TemplateIdentity;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Deletes the template with every version; mount it only while it is open. */
export function DeleteLaunchTemplateModal({
  template,
  onDismiss,
  onDeleted,
}: DeleteLaunchTemplateModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteTemplate = useDeleteLaunchTemplate();
  const name = template.launchTemplateName;

  function confirm(): void {
    deleteTemplate.mutate(template.launchTemplateId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted launch template ${name}.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete launch template ${name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete launch template"
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteTemplate.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Are you sure that you want to delete the launch template <b>{name}</b> (
        {template.launchTemplateId}) and all of its versions?
      </Box>
    </TypedConfirmationModal>
  );
}

interface VersionModalProps {
  template: TemplateIdentity;
  versionNumber: number;
  onDismiss: () => void;
}

export function SetDefaultVersionModal({ template, versionNumber, onDismiss }: VersionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setDefault = useSetDefaultLaunchTemplateVersion();
  const name = template.launchTemplateName;

  function confirm(): void {
    setDefault.mutate(
      { launchTemplateId: template.launchTemplateId, versionNumber },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Successfully set version ${versionNumber} as the default version of ${name}.`,
          }),
        onError: (error) => reportError(error, 'Failed to set the default version'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <ConfirmModal
      header="Set default version"
      confirmLabel="Set as default version"
      loading={setDefault.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Set version <b>{versionNumber}</b> as the default version of <b>{name}</b>? Launches that do
        not name a version use the default version.
      </Box>
    </ConfirmModal>
  );
}

interface DeleteVersionModalProps extends VersionModalProps {
  onDeleted: () => void;
}

/** The emulator refuses to delete the default version, so the menus never offer it. */
export function DeleteTemplateVersionModal({
  template,
  versionNumber,
  onDismiss,
  onDeleted,
}: DeleteVersionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVersion = useDeleteLaunchTemplateVersion();
  const name = template.launchTemplateName;

  function confirm(): void {
    deleteVersion.mutate(
      { launchTemplateId: template.launchTemplateId, versionNumber },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully deleted version ${versionNumber} of ${name}.`,
          });
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete the template version'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <ConfirmModal
      header="Delete template version"
      confirmLabel="Delete"
      loading={deleteVersion.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Are you sure that you want to delete version <b>{versionNumber}</b> of <b>{name}</b>?
      </Box>
    </ConfirmModal>
  );
}
