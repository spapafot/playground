import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceLink } from '../components/ResourceLink';
import { SettingsContainer } from '../components/SettingsContainer';
import { lambdaPaths } from '../lambda-paths';
import { useAsyncInvocation } from './async-invocation-api';
import { formatEventAge } from './event-age';

/** Configuration > Asynchronous invocation. */
export function AsyncInvocationSection({ functionName }: { functionName: string }) {
  const { data, error, isPending, refetch } = useAsyncInvocation(functionName);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="asynchronous invocation settings"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading asynchronous invocation settings" />;
  return (
    <SettingsContainer
      title="Asynchronous invocation"
      editHref={lambdaPaths.editAsyncInvocation(functionName)}
      items={[
        { label: 'Maximum age of event', value: formatEventAge(data.maximumEventAgeInSeconds) },
        { label: 'Retry attempts', value: data.maximumRetryAttempts },
        {
          label: 'Dead-letter queue service',
          value: data.deadLetterArn ? <ResourceLink arn={data.deadLetterArn} /> : 'None',
        },
      ]}
    />
  );
}
