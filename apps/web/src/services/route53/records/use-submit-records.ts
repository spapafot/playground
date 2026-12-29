import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { type FailureMessage, useNotifications } from '../../../shell/notifications';
import { route53Paths } from '../route53-paths';
import { useCreateRecords } from '../route53-queries';
import type { HostedZone } from '../route53-types';
import type { RecordDraft } from './record-drafts';
import { toNewRecord } from './record-form';
import { recordLabel } from './record-names';

interface SubmitRecords {
  submit: (drafts: readonly RecordDraft[]) => void;
  isSubmitting: boolean;
  failure: FailureMessage | undefined;
}

/** Creates the records in one change, all or none, and goes back to the hosted zone. */
export function useSubmitRecords(zone: HostedZone): SubmitRecords {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createRecords = useCreateRecords(zone.id);

  function submit(drafts: readonly RecordDraft[]): void {
    const records = drafts.map(({ values }) => toNewRecord(values, zone));
    createRecords.mutate(records, {
      onSuccess: () => {
        const [first] = records;
        notify({
          type: 'success',
          content:
            records.length === 1 && first
              ? `The ${recordLabel(first)} was created in ${zone.name}.`
              : `${records.length} records were created in ${zone.name}.`,
        });
        navigate(route53Paths.hostedZone(zone.id));
      },
    });
  }

  return {
    submit,
    isSubmitting: createRecords.isPending,
    failure: dialogFailure(createRecords.error, 'Failed to create records'),
  };
}
