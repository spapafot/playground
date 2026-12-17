import Button from '@cloudscape-design/components/button';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { s3QueryKeys } from '../s3-queries';
import { permissionsApi } from './permissions-api';

interface DeletePolicyButtonProps {
  bucketName: string;
  hasPolicy: boolean;
}

/** "Delete" in the Bucket policy header, with its typed confirmation. */
export function DeletePolicyButton({ bucketName, hasPolicy }: DeletePolicyButtonProps) {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const [isConfirming, setIsConfirming] = useState(false);
  const deletePolicy = useMutation<void, ApiError>({
    mutationFn: () => permissionsApi.deletePolicy(bucketName),
    onSuccess: async () => {
      notify({ type: 'success', content: 'Successfully deleted bucket policy.' });
      await queryClient.invalidateQueries({ queryKey: s3QueryKeys.permissions(bucketName) });
    },
    onError: (error) => {
      notify({
        type: 'error',
        header: 'Failed to delete bucket policy',
        content: error.message,
      });
    },
    onSettled: () => setIsConfirming(false),
  });

  return (
    <>
      <Button
        ariaLabel="Delete Bucket policy"
        disabled={!hasPolicy}
        onClick={() => setIsConfirming(true)}
      >
        Delete
      </Button>
      {isConfirming && (
        <TypedConfirmationModal
          visible
          title="Delete bucket policy"
          confirmationText="delete"
          fieldLabel="To confirm deletion, enter delete in the text input field."
          confirmLabel="Delete"
          loading={deletePolicy.isPending}
          onConfirm={() => deletePolicy.mutate()}
          onDismiss={() => setIsConfirming(false)}
        >
          Deleting the bucket policy can't be undone. Access that only this policy grants to the
          bucket "{bucketName}" ends right away.
        </TypedConfirmationModal>
      )}
    </>
  );
}
