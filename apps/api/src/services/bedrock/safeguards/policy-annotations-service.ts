import {
  type AutomatedReasoningPolicyAnnotation,
  GetAutomatedReasoningPolicyAnnotationsCommand,
  UpdateAutomatedReasoningPolicyAnnotationsCommand,
} from '@aws-sdk/client-bedrock';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import type { BuildReference } from './automated-reasoning-results-service.js';
import { resolvePolicyArn } from './automated-reasoning-service.js';

export interface PolicyAnnotationDto {
  /** The member of the annotation that is set, such as "addRuleFromNaturalLanguage". */
  type: string;
  details: Record<string, unknown>;
}

export interface AnnotationSetDto {
  /** Names this state of the set. */
  hash: string;
  annotations: PolicyAnnotationDto[];
}

/** The kinds that the page adds: a text for the model, no formal logic. */
export type NewAnnotation =
  | { type: 'addRuleFromNaturalLanguage'; naturalLanguage: string }
  | { type: 'updateFromRulesFeedback'; feedback: string; ruleIds: string[] };

interface AnnotationSet {
  policyArn: string;
  hash: string;
  annotations: AutomatedReasoningPolicyAnnotation[];
}

function toAnnotationDto(annotation: AutomatedReasoningPolicyAnnotation): PolicyAnnotationDto {
  const [type = '', details = {}] = Object.entries(annotation)[0] ?? [];
  return { type, details: details as Record<string, unknown> };
}

function toAnnotation(annotation: NewAnnotation): AutomatedReasoningPolicyAnnotation {
  if (annotation.type === 'addRuleFromNaturalLanguage') {
    return { addRuleFromNaturalLanguage: { naturalLanguage: annotation.naturalLanguage } };
  }
  const { feedback, ruleIds } = annotation;
  return { updateFromRulesFeedback: { feedback, ruleIds } };
}

async function readAnnotationSet(
  context: BedrockContext,
  { policyId, buildWorkflowId }: BuildReference,
): Promise<AnnotationSet> {
  const policyArn = await resolvePolicyArn(context, policyId);
  const response = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyAnnotationsCommand({ policyArn, buildWorkflowId }));
  return {
    policyArn,
    hash: response.annotationSetHash ?? '',
    annotations: response.annotations ?? [],
  };
}

/** Bedrock replaces the whole set, and refuses a set that was built from an older one. */
async function replaceAnnotations(
  context: BedrockContext,
  buildWorkflowId: string,
  { policyArn, hash }: AnnotationSet,
  annotations: AutomatedReasoningPolicyAnnotation[],
): Promise<void> {
  await context.bedrock().send(
    new UpdateAutomatedReasoningPolicyAnnotationsCommand({
      policyArn,
      buildWorkflowId,
      annotations,
      lastUpdatedAnnotationSetHash: hash,
    }),
  );
}

export async function getAnnotations(
  context: BedrockContext,
  build: BuildReference,
): Promise<AnnotationSetDto> {
  const { hash, annotations } = await readAnnotationSet(context, build);
  return { hash, annotations: annotations.map(toAnnotationDto) };
}

export async function addAnnotation(
  context: BedrockContext,
  build: BuildReference,
  annotation: NewAnnotation,
): Promise<void> {
  const current = await readAnnotationSet(context, build);
  await replaceAnnotations(context, build.buildWorkflowId, current, [
    ...current.annotations,
    toAnnotation(annotation),
  ]);
}

/** An annotation has no ID, so its position counts only in the set that the page shows. */
export async function deleteAnnotation(
  context: BedrockContext,
  build: BuildReference,
  position: number,
  shownHash: string,
): Promise<void> {
  const current = await readAnnotationSet(context, build);
  if (current.hash !== shownHash) throw changedSinceOpenedError('The list of annotations');
  await replaceAnnotations(
    context,
    build.buildWorkflowId,
    current,
    current.annotations.filter((_annotation, index) => index !== position),
  );
}
