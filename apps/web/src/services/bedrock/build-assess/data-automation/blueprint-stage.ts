import { formatStage } from '../build-assess-format';
import type {
  Blueprint,
  BlueprintStage,
  BlueprintStageContent,
  BlueprintStageDetails,
} from '../build-assess-types';

export function findStage(
  blueprint: Blueprint,
  stage: string | null,
): BlueprintStageDetails | undefined {
  return blueprint.stages.find((candidate) => candidate.stage === stage);
}

/** The stage that a page asks for, or the one that was changed last. */
export function shownStage(
  blueprint: Blueprint,
  requestedStage: string | null,
): BlueprintStageDetails | undefined {
  return (
    findStage(blueprint, requestedStage) ??
    findStage(blueprint, blueprint.stage) ??
    blueprint.stages[0]
  );
}

export function otherStage(stage: BlueprintStage): BlueprintStage {
  return stage === 'LIVE' ? 'DEVELOPMENT' : 'LIVE';
}

/** "Live stage". */
export function stageLabel(stage: BlueprintStage): string {
  return `${formatStage(stage)} stage`;
}

export function contentOf({ schema, kmsKeyId }: BlueprintStageContent): BlueprintStageContent {
  return { schema, kmsKeyId };
}

export function hasSameContent(a: BlueprintStageContent, b: BlueprintStageContent): boolean {
  return a.schema === b.schema && a.kmsKeyId === b.kmsKeyId;
}
