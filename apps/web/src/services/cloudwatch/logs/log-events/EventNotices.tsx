import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ActionLink } from '../../../../components/ActionLink';

interface OlderEventsNoticeProps {
  isLoading: boolean;
  /** True when the last backward page was full, so older events may exist. */
  hasOlder: boolean;
  onLoad: () => void;
}

/**
 * The first row of a stream's events. Each notice is one inline element, so a SpaceBetween that
 * holds it (the text view) keeps its text and link together on one line.
 */
export function OlderEventsNotice({ isLoading, hasOlder, onLoad }: OlderEventsNoticeProps) {
  if (isLoading) {
    return <StatusIndicator type="loading">Loading older events</StatusIndicator>;
  }
  if (hasOlder) {
    return (
      <span>
        There are older events to load. <ActionLink onClick={onLoad}>Load more.</ActionLink>
      </span>
    );
  }
  return (
    <span>
      No older events at this moment.{' '}
      <ActionLink onClick={onLoad}>
        <i>Retry</i>
      </ActionLink>
    </span>
  );
}

interface NewerEventsNoticeProps {
  isLoading: boolean;
  onResume: () => void;
}

/** The last row of a stream's events; Resume looks once for events written since. */
export function NewerEventsNotice({ isLoading, onResume }: NewerEventsNoticeProps) {
  if (isLoading) {
    return <StatusIndicator type="loading">Loading newer events</StatusIndicator>;
  }
  return (
    <span>
      No newer events at this moment. <i>Auto retry paused.</i>{' '}
      <ActionLink onClick={onResume}>Resume</ActionLink>
    </span>
  );
}

interface LoadMoreNoticeProps {
  isLoading: boolean;
  onLoad: () => void;
}

/** The last row of search results while FilterLogEvents has more pages. */
export function LoadMoreNotice({ isLoading, onLoad }: LoadMoreNoticeProps) {
  if (isLoading) {
    return <StatusIndicator type="loading">Loading more events</StatusIndicator>;
  }
  return <ActionLink onClick={onLoad}>Load more.</ActionLink>;
}
