import { useState } from 'react';

import type { ResourceOptionType } from '../components/ResourceArnField';
import type { DestinationCondition } from './async-invocation-api';

/** What produces the records: asynchronous invocations, or the failed batches of a trigger. */
export type DestinationSource = 'async' | 'mapping';

export interface DestinationTypeOption {
  value: ResourceOptionType;
  label: string;
  arnPrefix: string;
}

const SQS_TYPE: DestinationTypeOption = {
  value: 'queues',
  label: 'SQS queue',
  arnPrefix: 'arn:aws:sqs:',
};
const DESTINATION_TYPES: DestinationTypeOption[] = [
  { value: 'topics', label: 'SNS topic', arnPrefix: 'arn:aws:sns:' },
  SQS_TYPE,
  { value: 'functions', label: 'Lambda function', arnPrefix: 'arn:aws:lambda:' },
  { value: 'event-buses', label: 'EventBridge event bus', arnPrefix: 'arn:aws:events:' },
  { value: 'buckets', label: 'S3 bucket', arnPrefix: 'arn:aws:s3:' },
];
/** Lambda sends the failed batches of a trigger only to these. */
const MAPPING_TYPES: ResourceOptionType[] = ['topics', 'queues', 'buckets'];
/** A bucket takes failure records only. */
const SUCCESS_TYPES: ResourceOptionType[] = ['topics', 'queues', 'functions', 'event-buses'];

export function allowedDestinationTypes(
  source: DestinationSource,
  condition: DestinationCondition,
): DestinationTypeOption[] {
  if (source === 'mapping') {
    return DESTINATION_TYPES.filter(({ value }) => MAPPING_TYPES.includes(value));
  }
  return condition === 'OnSuccess'
    ? DESTINATION_TYPES.filter(({ value }) => SUCCESS_TYPES.includes(value))
    : DESTINATION_TYPES;
}

/** The fields of the Add destination form and the rules between them. */
export function useDestinationForm() {
  const [source, setSource] = useState<DestinationSource>('async');
  const [mappingUuid, setMappingUuid] = useState('');
  const [condition, setCondition] = useState<DestinationCondition>('OnFailure');
  const [type, setType] = useState<DestinationTypeOption>(SQS_TYPE);
  const [destinationArn, setDestinationArn] = useState('');
  const [addRequiredPermissions, setAddRequiredPermissions] = useState(true);
  const types = allowedDestinationTypes(source, condition);

  function changeType(value: string | undefined): void {
    setType(types.find((option) => option.value === value) ?? SQS_TYPE);
    setDestinationArn('');
  }

  /** Keeps the chosen type only while the new source and condition still offer it. */
  function changeScope(nextSource: DestinationSource, nextCondition: DestinationCondition): void {
    setSource(nextSource);
    setCondition(nextCondition);
    const nextTypes = allowedDestinationTypes(nextSource, nextCondition);
    if (!nextTypes.some(({ value }) => value === type.value)) {
      setType(SQS_TYPE);
      setDestinationArn('');
    }
  }

  return {
    source,
    mappingUuid,
    condition,
    type,
    types,
    destinationArn,
    addRequiredPermissions,
    setMappingUuid,
    setDestinationArn,
    setAddRequiredPermissions,
    changeType,
    changeSource: (next: DestinationSource) =>
      // Lambda has no success records for triggers
      changeScope(next, next === 'mapping' ? 'OnFailure' : condition),
    changeCondition: (next: DestinationCondition) => changeScope(source, next),
    isMappingValid: source === 'async' || mappingUuid !== '',
    isArnValid: destinationArn.startsWith(type.arnPrefix),
  };
}
