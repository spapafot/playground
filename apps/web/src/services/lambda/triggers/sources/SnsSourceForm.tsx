import { useState } from 'react';

import { ResourceArnField } from '../../components/ResourceArnField';
import { resourceName } from '../../resource-links';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const TOPIC_ARN_PREFIX = 'arn:aws:sns:';

export function SnsSourceForm({ onSubmit }: SourceFormProps) {
  const [topicArn, setTopicArn] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const hasTopic = topicArn.startsWith(TOPIC_ARN_PREFIX);

  function submit(): void {
    setIsSubmitted(true);
    if (!hasTopic) return;
    onSubmit({ kind: 'push', input: { source: 'sns', topicArn } }, resourceName(topicArn));
  }

  return (
    <SourceFormFrame note={permissionNote('Amazon SNS')} onSubmit={submit}>
      <ResourceArnField
        type="topics"
        label="SNS topic"
        description="Select the SNS topic to subscribe to."
        errorText={isSubmitted && !hasTopic ? 'Enter the ARN of an SNS topic.' : undefined}
        value={topicArn}
        onChange={setTopicArn}
      />
    </SourceFormFrame>
  );
}
