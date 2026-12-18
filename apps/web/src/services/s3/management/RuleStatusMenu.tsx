import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { s3QueryKeys } from '../s3-queries';
import { managementApi, type RuleKind } from './management-api';

const ENABLE_ID = 'enable';
const DISABLE_ID = 'disable';

interface StatusChange {
  names: string[];
  enabled: boolean;
}

interface RuleStatusMenuProps {
  bucketName: string;
  kind: RuleKind;
  selectedRules: { name: string; enabled: boolean }[];
}

/** The "Actions" of the rule tables: enables or disables the selected rules. */
export function RuleStatusMenu({ bucketName, kind, selectedRules }: RuleStatusMenuProps) {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const changeStatus = useMutation<void, ApiError, StatusChange>({
    mutationFn: ({ names, enabled }) =>
      managementApi.setRulesEnabled(bucketName, kind, names, enabled),
    onSuccess: (_result, { names, enabled }) =>
      notify({
        type: 'success',
        content: `Successfully ${enabled ? 'enabled' : 'disabled'} ${names.join(', ')}.`,
      }),
    onError: (error) => reportError(error, 'Failed to change the rule status'),
    // Some rules may have changed before one failed
    onSettled: () => queryClient.invalidateQueries({ queryKey: s3QueryKeys.bucket(bucketName) }),
  });

  return (
    <ButtonDropdown
      loading={changeStatus.isPending}
      disabled={selectedRules.length === 0}
      items={[
        {
          id: ENABLE_ID,
          text: 'Enable rule',
          disabled: selectedRules.every((rule) => rule.enabled),
        },
        {
          id: DISABLE_ID,
          text: 'Disable rule',
          disabled: selectedRules.every((rule) => !rule.enabled),
        },
      ]}
      onItemClick={({ detail }) =>
        changeStatus.mutate({
          names: selectedRules.map(({ name }) => name),
          enabled: detail.id === ENABLE_ID,
        })
      }
    >
      Actions
    </ButtonDropdown>
  );
}
