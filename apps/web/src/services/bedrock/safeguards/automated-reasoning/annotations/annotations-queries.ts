import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { useBedrockMutation } from '../../../bedrock-queries';
import { policyKeys } from '../../safeguards-queries';
import {
  addAnnotation,
  type AnnotationDeletion,
  type AnnotationSet,
  deleteAnnotation,
  getAnnotations,
  type NewAnnotation,
} from './annotations-api';

function annotationsKey(policyId: string, workflowId: string) {
  return [...policyKeys.build(policyId, workflowId), 'annotations'] as const;
}

/** Reads nothing without a build. */
export function useAnnotations(
  policyId: string,
  workflowId: string | undefined,
): UseQueryResult<AnnotationSet, ApiError> {
  return useQuery<AnnotationSet, ApiError>({
    queryKey: annotationsKey(policyId, workflowId ?? ''),
    queryFn: () => getAnnotations(policyId, workflowId ?? ''),
    enabled: workflowId !== undefined,
  });
}

export function useAddAnnotation(policyId: string, workflowId: string) {
  return useBedrockMutation(
    (annotation: NewAnnotation) => addAnnotation(policyId, workflowId, annotation),
    () => [annotationsKey(policyId, workflowId)],
  );
}

export function useDeleteAnnotation(policyId: string, workflowId: string) {
  return useBedrockMutation(
    (deletion: AnnotationDeletion) => deleteAnnotation(policyId, workflowId, deletion),
    () => [annotationsKey(policyId, workflowId)],
  );
}
