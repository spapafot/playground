import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../api/client';
import { useNotifications } from '../../shell/notifications';
import { s3QueryKeys } from './s3-queries';

interface SaveBucketSettingOptions<Input> {
  bucketName: string;
  save: (input: Input) => Promise<unknown>;
  /** The notification after a save, for example "Successfully edited bucket policy." */
  successText: string;
  /** The page opened after a save. */
  returnPath: string;
}

export interface SaveBucketSetting<Input> {
  save: (input: Input) => void;
  isSaving: boolean;
  errorText: string | undefined;
}

/** Saves one bucket setting, refreshes what is shown of the bucket and returns to its tab. */
export function useSaveBucketSetting<Input>({
  bucketName,
  save,
  successText,
  returnPath,
}: SaveBucketSettingOptions<Input>): SaveBucketSetting<Input> {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const mutation = useMutation<unknown, ApiError, Input>({
    mutationFn: save,
    onSuccess: async () => {
      // Waiting for the refetch keeps the tab from showing the old value for a moment
      await queryClient.invalidateQueries({ queryKey: s3QueryKeys.bucket(bucketName) });
      notify({ type: 'success', content: successText });
      navigate(returnPath);
    },
  });
  return {
    save: mutation.mutate,
    isSaving: mutation.isPending,
    errorText: mutation.error?.message,
  };
}
