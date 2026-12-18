import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { externalPaths } from '../lambda-paths';
import './monitor.css';

/** A request ID may break after its third hyphen: "5624e06d-c095-4633-" over "8a09-<12 hex>". */
const REQUEST_ID_BREAK_HYPHEN = 3;

/**
 * A value that breaks over two lines at one place only, when its column is too narrow. Without
 * this the browser breaks request IDs at every hyphen, or never breaks a log stream name.
 */
function TwoPartValue({ value, breakAt }: { value: string; breakAt: number }) {
  if (breakAt <= 0 || breakAt >= value.length) {
    return <span className="lambda-log-value">{value}</span>;
  }
  return (
    <>
      <span className="lambda-log-value">{value.slice(0, breakAt)}</span>
      <wbr />
      <span className="lambda-log-value">{value.slice(breakAt)}</span>
    </>
  );
}

/** "2026-11-14T14:50:46.953Z", which may break before the time. */
export function TimestampValue({ value }: { value: string | null }) {
  if (!value) return <>{EMPTY_VALUE}</>;
  return <TwoPartValue value={value} breakAt={value.indexOf('T')} />;
}

export function RequestIdValue({ value }: { value: string | null }) {
  if (!value) return <>{EMPTY_VALUE}</>;
  let breakAt = -1;
  for (let hyphen = 0; hyphen < REQUEST_ID_BREAK_HYPHEN; hyphen += 1) {
    breakAt = value.indexOf('-', breakAt + 1);
    if (breakAt < 0) break;
  }
  return <TwoPartValue value={value} breakAt={breakAt < 0 ? -1 : breakAt + 1} />;
}

/** A link to a log stream of the function, which may break after the version. */
export function LogStreamLink({ logGroup, name }: { logGroup: string; name: string | null }) {
  if (!name) return <>{EMPTY_VALUE}</>;
  return (
    <RouterLink href={externalPaths.logStream(logGroup, name)}>
      <TwoPartValue value={name} breakAt={name.indexOf(']') + 1} />
    </RouterLink>
  );
}
