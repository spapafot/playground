import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ActionLink } from '../ActionLink';

interface OlderEventsNoticeProps {
  isLoading: boolean;
  /** True when the last backward page was full, so older events may exist. */
  hasOlder: boolean;
  onLoad: () => void;
}

/** The first row of a stream's events. */
export function OlderEventsNotice({ isLoading, hasOlder, onLoad }: OlderEventsNoticeProps) {
  if (isLoading) {
    return <StatusIndicator type="loading">Loading older events</StatusIndicator>;
  }
  if (hasOlder) {
    return (
      <>
        There are older events to load. <ActionLink onClick={onLoad}>Load more.</ActionLink>
      </>
    );
  }
  return (
    <>
      No older events at this moment.{' '}
      <ActionLink onClick={onLoad}>
        <i>Retry</i>
      </ActionLink>
    </>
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
    <>
      No newer events at this moment. <i>Auto retry paused.</i>{' '}
      <ActionLink onClick={onResume}>Resume</ActionLink>
    </>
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
