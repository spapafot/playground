import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../api/client';
import { useNotifications } from '../../shell/notifications';
import { s3QueryKeys } from './s3-queries';

interface ChangeBucketSettingOptions<Input> {
  bucketName: string;
  save: (input: Input) => Promise<unknown>;
  /** The notification after a save, for example "Successfully edited bucket policy." */
  successText: string;
  onSaved: () => void;
}

interface SaveBucketSettingOptions<Input> extends Omit<
  ChangeBucketSettingOptions<Input>,
  'onSaved'
> {
  /** The page opened after a save. */
  returnPath: string;
}

export interface SaveBucketSetting<Input> {
  save: (input: Input) => void;
  isSaving: boolean;
  errorText: string | undefined;
}

/** Changes one bucket setting and refreshes what is shown of the bucket. */
export function useChangeBucketSetting<Input>({
  bucketName,
  save,
  successText,
  onSaved,
}: ChangeBucketSettingOptions<Input>): SaveBucketSetting<Input> {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const mutation = useMutation<unknown, ApiError, Input>({
    mutationFn: save,
    onSuccess: async () => {
      // Waiting for the refetch keeps the tab from showing the old value for a moment
      await queryClient.invalidateQueries({ queryKey: s3QueryKeys.bucket(bucketName) });
      notify({ type: 'success', content: successText });
      onSaved();
    },
  });
  return {
    save: mutation.mutate,
    isSaving: mutation.isPending,
    errorText: mutation.error?.message,
  };
}

/** Saves an edit page's setting and returns to the tab it belongs to. */
export function useSaveBucketSetting<Input>({
  returnPath,
  ...options
}: SaveBucketSettingOptions<Input>): SaveBucketSetting<Input> {
  const navigate = useNavigate();
  return useChangeBucketSetting<Input>({ ...options, onSaved: () => navigate(returnPath) });
}
