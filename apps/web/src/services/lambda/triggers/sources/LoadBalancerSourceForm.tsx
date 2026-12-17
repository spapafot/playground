import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { ResourceArnField } from '../../components/ResourceArnField';
import { OptionalLabel } from '../OptionalLabel';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const LISTENER_ARN_PATTERN = /^arn:aws:elasticloadbalancing:.+:listener\/app\/([^/]+)\/.+/;

export function LoadBalancerSourceForm({ onSubmit }: SourceFormProps) {
  const [listenerArn, setListenerArn] = useState('');
  const [host, setHost] = useState('');
  const [path, setPath] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const loadBalancerName = LISTENER_ARN_PATTERN.exec(listenerArn)?.[1];
  const isPathValid = path.startsWith('/');

  function submit(): void {
    setIsSubmitted(true);
    if (!loadBalancerName || !isPathValid) return;
    const input = {
      source: 'elasticloadbalancing' as const,
      listenerArn,
      path,
      host: host || undefined,
    };
    onSubmit({ kind: 'push', input }, loadBalancerName);
  }

  return (
    <SourceFormFrame note={permissionNote('Elastic Load Balancing')} onSubmit={submit}>
      <ResourceArnField
        type="listeners"
        label="Listener"
        description="Choose or enter the ARN of a listener of an Application Load Balancer. Lambda adds a rule and a target group to it."
        errorText={
          isSubmitted && !loadBalancerName
            ? 'Enter the ARN of an Application Load Balancer listener.'
            : undefined
        }
        value={listenerArn}
        onChange={setListenerArn}
      />
      <FormField
        label={<OptionalLabel text="Host" />}
        description="The host name of the requests that trigger your function."
      >
        <Input
          value={host}
          ariaLabel="Host"
          placeholder="e.g. api.example.com"
          onChange={({ detail }) => setHost(detail.value.trim())}
        />
      </FormField>
      <FormField
        label="Path"
        description="The path of the requests that trigger your function."
        errorText={isSubmitted && !isPathValid ? 'Enter a path that starts with "/".' : undefined}
      >
        <Input
          value={path}
          ariaLabel="Path"
          placeholder="e.g. /orders/*"
          onChange={({ detail }) => setPath(detail.value.trim())}
        />
      </FormField>
    </SourceFormFrame>
  );
}
