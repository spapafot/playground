import Popover from '@cloudscape-design/components/popover';

// A sync can have one warning for each file
const MAX_SHOWN_WARNINGS = 10;

/** The number of warnings of a sync, which opens their texts. */
export function SyncWarnings({ reasons }: { reasons: readonly string[] }) {
  if (reasons.length === 0) return <>0</>;
  const hiddenCount = reasons.length - MAX_SHOWN_WARNINGS;
  return (
    <Popover
      header="Warnings of the sync"
      size="large"
      dismissAriaLabel="Close warnings"
      content={
        <ul>
          {reasons.slice(0, MAX_SHOWN_WARNINGS).map((reason, index) => (
            // Two files can fail with the same text
            <li key={index}>{reason}</li>
          ))}
          {hiddenCount > 0 && <li>And {hiddenCount} more.</li>}
        </ul>
      }
    >
      {reasons.length === 1 ? '1 warning' : `${reasons.length} warnings`}
    </Popover>
  );
}
