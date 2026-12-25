import type { ObjectFilter } from '../s3-types';
import { describeObjectFilter } from './object-filter';

/** The filter of a configuration in a table cell, one condition per line. */
export function ObjectFilterSummary({
  filter,
  accessPointArn,
}: {
  filter: ObjectFilter;
  accessPointArn?: string | null;
}) {
  return (
    <>
      {describeObjectFilter(filter, accessPointArn).map((line) => (
        <div key={line}>{line}</div>
      ))}
    </>
  );
}
