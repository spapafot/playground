import { downloadTextFile } from '../../../utils/download-text-file';
import { toCsvFile } from '../../ec2/shared/csv-file';
import type { DomainValidation } from '../acm-types';

const COLUMNS = ['Domain Name', 'Record Name', 'Record Type', 'Record Value'];

/** One line per domain name with its CNAME record, for whoever manages the DNS. */
export function toValidationCsv(validations: readonly DomainValidation[]): string {
  return toCsvFile(
    COLUMNS,
    validations.map(({ domainName, record }) => [
      domainName,
      record?.name ?? '',
      record?.type ?? '',
      record?.value ?? '',
    ]),
  );
}

export function downloadValidationCsv(
  certificateId: string,
  validations: readonly DomainValidation[],
): void {
  downloadTextFile(`${certificateId}.csv`, toValidationCsv(validations), 'text/csv;charset=utf-8');
}
