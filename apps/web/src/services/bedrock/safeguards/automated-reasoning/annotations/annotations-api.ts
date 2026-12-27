import { request } from '../../../../../api/client';

export interface PolicyAnnotation {
  /** Such as "addRuleFromNaturalLanguage". */
  type: string;
  details: Record<string, unknown>;
}

export interface AnnotationSet {
  /** Names this state of the set. */
  hash: string;
  annotations: PolicyAnnotation[];
}

export type NewAnnotation =
  | { type: 'addRuleFromNaturalLanguage'; naturalLanguage: string }
  | { type: 'updateFromRulesFeedback'; feedback: string; ruleIds: string[] };

export interface AnnotationDeletion {
  position: number;
  /** The hash of the set that the position belongs to. */
  hash: string;
}

function annotationsPath(policyId: string, workflowId: string): string {
  const [policy, workflow] = [policyId, workflowId].map(encodeURIComponent);
  return `/bedrock/automated-reasoning-policies/${policy}/build-workflows/${workflow}/annotations`;
}

export async function getAnnotations(policyId: string, workflowId: string): Promise<AnnotationSet> {
  const path = annotationsPath(policyId, workflowId);
  return (await request<{ annotationSet: AnnotationSet }>(path)).annotationSet;
}

export function addAnnotation(
  policyId: string,
  workflowId: string,
  annotation: NewAnnotation,
): Promise<void> {
  return request<void>(annotationsPath(policyId, workflowId), {
    method: 'POST',
    body: annotation,
  });
}

export function deleteAnnotation(
  policyId: string,
  workflowId: string,
  { position, hash }: AnnotationDeletion,
): Promise<void> {
  const query = new URLSearchParams({ hash });
  return request<void>(`${annotationsPath(policyId, workflowId)}/${position}?${query}`, {
    method: 'DELETE',
  });
}
