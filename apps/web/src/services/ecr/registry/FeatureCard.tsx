import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';

interface FeatureCardProps<Data> {
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  query: { data: Data | undefined; error: ApiError | null; refetch: () => Promise<unknown> };
  /** What the feature is set to now. */
  toStatus: (data: Data) => KeyValuePairsProps.Item[];
}

/** One feature of the private registry, with its state and the way to its page. */
export function FeatureCard<Data>({
  title,
  description,
  actionLabel,
  href,
  query: { data, error, refetch },
  toStatus,
}: FeatureCardProps<Data>) {
  const followLink = useFollowLink();

  function renderStatus() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel={title.toLowerCase()}
          onRetry={() => void refetch()}
        />
      );
    }
    if (data === undefined) return <LoadingState text={`Loading ${title.toLowerCase()}`} />;
    return <KeyValuePairs columns={3} items={toStatus(data)} />;
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
          actions={
            <Button
              href={href}
              ariaLabel={`${actionLabel} ${title.toLowerCase()}`}
              onFollow={followLink}
            >
              {actionLabel}
            </Button>
          }
        >
          {title}
        </Header>
      }
    >
      {renderStatus()}
    </Container>
  );
}
