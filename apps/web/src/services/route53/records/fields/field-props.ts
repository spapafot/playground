import type { DnsRecord, HostedZone } from '../../route53-types';
import type { RecordFormErrors, RecordFormValues } from '../record-form';

export interface RecordFieldProps {
  values: RecordFormValues;
  errors: RecordFormErrors;
  onChange: (changes: Partial<RecordFormValues>) => void;
}

export interface ZoneRecords {
  zone: HostedZone;
  /** The records of the zone, for an alias to one of them. */
  records: readonly DnsRecord[];
}
