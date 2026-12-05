import { NotFoundState } from '../../../components/NotFoundState';
import { snsPaths } from '../sns-paths';

export function TopicNotFound({ topicArn }: { topicArn: string }) {
  return (
    <NotFoundState
      title="Topic not found"
      message={`The topic ${topicArn} does not exist.`}
      backHref={snsPaths.topics}
      backText="Go to Topics"
    />
  );
}
