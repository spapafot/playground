import type { SourceFormProps } from './sources/source-form';
import { ApiGatewaySourceForm } from './sources/ApiGatewaySourceForm';
import { EventBridgeSourceForm } from './sources/EventBridgeSourceForm';
import { IotSourceForm } from './sources/IotSourceForm';
import { LoadBalancerSourceForm } from './sources/LoadBalancerSourceForm';
import { LogsSourceForm } from './sources/LogsSourceForm';
import { PollerSourceForm } from './sources/PollerSourceForm';
import { S3SourceForm } from './sources/S3SourceForm';
import { SchedulerSourceForm } from './sources/SchedulerSourceForm';
import { SnsSourceForm } from './sources/SnsSourceForm';
import type { TriggerSource } from './trigger-source-options';

/** The fields of the source chosen in Add trigger. */
export function SourceForm({ source, ...props }: SourceFormProps & { source: TriggerSource }) {
  switch (source) {
    case 'apigateway':
      return <ApiGatewaySourceForm {...props} />;
    case 'elasticloadbalancing':
      return <LoadBalancerSourceForm {...props} />;
    case 'eventbridge':
      return <EventBridgeSourceForm {...props} />;
    case 'iot':
      return <IotSourceForm {...props} />;
    case 'logs':
      return <LogsSourceForm {...props} />;
    case 's3':
      return <S3SourceForm {...props} />;
    case 'scheduler':
      return <SchedulerSourceForm {...props} />;
    case 'sns':
      return <SnsSourceForm {...props} />;
    default:
      // A new source starts from its own defaults, such as the batch size
      return <PollerSourceForm key={source} source={source} onSubmit={props.onSubmit} />;
  }
}
