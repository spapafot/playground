import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { externalPaths } from '../lambda-paths';
import './monitor.css';

/** A value that must not break over lines, such as a request ID or a timestamp. */
export function UnbrokenValue({ value }: { value: string | null }) {
  return <span className="lambda-log-value">{value ?? EMPTY_VALUE}</span>;
}

/**
 * A link to a log stream of the function. Stream names (`2026/11/14/[$LATEST]<32 hex>`) have no
 * break opportunity, so one is offered after the version.
 */
export function LogStreamLink({ logGroup, name }: { logGroup: string; name: string | null }) {
  if (!name) return <>{EMPTY_VALUE}</>;
  const versionEnd = name.indexOf(']') + 1;
  return (
    <RouterLink href={externalPaths.logStream(logGroup, name)}>
      {name.slice(0, versionEnd)}
      <wbr />
      {name.slice(versionEnd)}
    </RouterLink>
  );
}
