// Limits of the pipeline test API
const MAX_TEST_RECORDS = 100;
const MAX_RECORD_BYTES = 256 * 1024;
const JSON_FORMAT = 'JSON';

/** A plain message for sample records the test would refuse, or undefined. */
export function validateSampleRecords(
  records: readonly string[],
  recordFormat: string,
): string | undefined {
  if (records.length === 0) return 'Enter at least one sample record.';
  if (records.length > MAX_TEST_RECORDS) return `Enter up to ${MAX_TEST_RECORDS} sample records.`;
  const encoder = new TextEncoder();
  if (records.some((record) => encoder.encode(record).length > MAX_RECORD_BYTES)) {
    return 'Each sample record can be up to 256 KB.';
  }
  if (recordFormat !== JSON_FORMAT) return undefined;
  const invalid = records.findIndex((record) => {
    try {
      JSON.parse(record);
      return false;
    } catch {
      return true;
    }
  });
  return invalid === -1 ? undefined : `Record ${invalid + 1} is not valid JSON.`;
}
