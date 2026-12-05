import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';

const FILTER_PATTERNS_URL =
  'https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntax.html';

interface LogEventsHeaderProps {
  isRefreshing: boolean;
  onRefresh: () => void;
}

/** "Log events" with the console's description; only Refresh of its actions is built. */
export function LogEventsHeader({ isRefreshing, onRefresh }: LogEventsHeaderProps) {
  return (
    <Header
      variant="h1"
      description={
        <>
          You can use the filter bar below to search for and match terms, phrases, or values in your
          log events.{' '}
          <Link external href={FILTER_PATTERNS_URL}>
            Learn more about filter patterns
          </Link>
        </>
      }
      actions={
        <Button iconName="refresh" ariaLabel="Refresh" loading={isRefreshing} onClick={onRefresh} />
      }
    >
      Log events
    </Header>
  );
}
