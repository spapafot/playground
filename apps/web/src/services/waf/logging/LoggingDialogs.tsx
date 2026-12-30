import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { wafApi } from '../waf-api';
import { useWafSave } from '../waf-queries';
import type { SettingsEdit, WafKey, WebAclDetail } from '../waf-types';
import { toVisibilityDraft, toVisibilityEdit, withSampledRequests } from './visibility-draft';

interface DisableLoggingDialogProps {
  webAclKey: WafKey;
  onDismiss: () => void;
}

export function DisableLoggingDialog({ webAclKey, onDismiss }: DisableLoggingDialogProps) {
  const { notify } = useNotifications();
  const disable = useWafSave(() => wafApi.disableLogging(webAclKey));

  function confirm(): void {
    disable.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `The logging of ${webAclKey.name} was turned off.` });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title="Disable logging"
      confirmLabel="Disable"
      loading={disable.isPending}
      error={dialogFailure(disable.error, 'Failed to disable the logging')}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      New requests to {webAclKey.name} are no longer logged, and its redacted fields and filters are
      deleted. The logs until now stay in their destination.
    </ConfirmModal>
  );
}

interface SwitchSampledRequestsDialogProps {
  webAcl: WebAclDetail;
  isEnabling: boolean;
  onDismiss: () => void;
}

/** Turns the samples of all rules on or off at once. */
export function SwitchSampledRequestsDialog({
  webAcl,
  isEnabling,
  onDismiss,
}: SwitchSampledRequestsDialogProps) {
  const { notify } = useNotifications();
  const save = useWafSave((edit: SettingsEdit) => wafApi.changeWebAclSettings(webAcl, edit));
  const verb = isEnabling ? 'Enable' : 'Disable';

  function confirm(): void {
    const opened = toVisibilityDraft(webAcl);
    save.mutate(toVisibilityEdit(opened, withSampledRequests(opened, isEnabling)), {
      onSuccess: () => {
        const state = isEnabling ? 'on' : 'off';
        notify({
          type: 'success',
          content: `The sampled requests of ${webAcl.name} were turned ${state}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title={`${verb} sampled requests`}
      confirmLabel={verb}
      loading={save.isPending}
      error={dialogFailure(save.error, `Failed to ${verb.toLowerCase()} the sampled requests`)}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      {isEnabling
        ? `AWS WAF keeps samples of the default action and of every rule of ${webAcl.name}.`
        : `AWS WAF keeps no samples of the default action and of any rule of ${webAcl.name}.`}
    </ConfirmModal>
  );
}
