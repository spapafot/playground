import { type DBRecommendation, paginateDescribeDBRecommendations } from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';
import { OPERATIONS_MAX_RECORDS } from './sources-service.js';

export interface RecommendedActionDto {
  title: string | null;
  description: string | null;
  /** The API operation that would apply it, for example "ModifyDBInstance". */
  operation: string | null;
}

/** The DB instance or cluster a recommendation is about. */
export interface RecommendationResourceDto {
  kind: 'instance' | 'cluster';
  id: string;
}

export interface RecommendationDto {
  id: string;
  typeId: string | null;
  /** high, medium, low or informational. */
  severity: string | null;
  /** active, dismissed, pending or resolved. */
  status: string | null;
  category: string | null;
  source: string | null;
  /** The recommendation type's short texts, the list's "Detection" and "Recommendation". */
  typeDetection: string | null;
  typeRecommendation: string | null;
  /** The longer texts, which name the resource. */
  detection: string | null;
  recommendation: string | null;
  reason: string | null;
  description: string | null;
  impact: string | null;
  resourceArn: string | null;
  resource: RecommendationResourceDto | null;
  createdTime: string | null;
  updatedTime: string | null;
  recommendedActions: RecommendedActionDto[];
}

// arn:aws:rds:<region>:<account>:db:<id> and ...:cluster:<id>
const RESOURCE_ARN = /^arn:[^:]+:rds:[^:]*:[^:]*:(db|cluster):(.+)$/;

export function toRecommendationResource(
  resourceArn: string | undefined,
): RecommendationResourceDto | null {
  const match = RESOURCE_ARN.exec(resourceArn ?? '');
  if (!match?.[1] || !match[2]) return null;
  return { kind: match[1] === 'db' ? 'instance' : 'cluster', id: match[2] };
}

export function toRecommendationDto(recommendation: DBRecommendation): RecommendationDto {
  return {
    id: recommendation.RecommendationId ?? '',
    typeId: recommendation.TypeId ?? null,
    severity: recommendation.Severity ?? null,
    status: recommendation.Status ?? null,
    category: recommendation.Category ?? null,
    source: recommendation.Source ?? null,
    typeDetection: recommendation.TypeDetection ?? recommendation.Detection ?? null,
    typeRecommendation: recommendation.TypeRecommendation ?? recommendation.Recommendation ?? null,
    detection: recommendation.Detection ?? null,
    recommendation: recommendation.Recommendation ?? null,
    reason: recommendation.Reason ?? null,
    description: recommendation.Description ?? null,
    impact: recommendation.Impact ?? null,
    resourceArn: recommendation.ResourceArn ?? null,
    resource: toRecommendationResource(recommendation.ResourceArn),
    createdTime: toIsoString(recommendation.CreatedTime),
    updatedTime: toIsoString(recommendation.UpdatedTime),
    recommendedActions: (recommendation.RecommendedActions ?? []).map((action) => ({
      title: action.Title ?? null,
      description: action.Description ?? null,
      operation: action.Operation ?? null,
    })),
  };
}

/** Every recommendation of the account, whatever its status. */
export async function listRecommendations(context: RdsContext): Promise<RecommendationDto[]> {
  const recommendations: RecommendationDto[] = [];
  const pages = paginateDescribeDBRecommendations(
    { client: context.rds() },
    { MaxRecords: OPERATIONS_MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const recommendation of page.DBRecommendations ?? []) {
      recommendations.push(toRecommendationDto(recommendation));
    }
  }
  return recommendations;
}
