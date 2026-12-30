import type {
  CacheBehavior,
  DefaultCacheBehavior,
  EventType,
  FunctionAssociation,
  LambdaFunctionAssociation,
} from '@aws-sdk/client-cloudfront';
import { toItemList } from '../merge-changes.js';

/** A function that a behavior runs at one of the four events of a request. */
export interface EdgeFunction {
  kind: 'cloudfront-function' | 'lambda';
  /** Of a published CloudFront function, or of a version of a Lambda function. */
  arn: string;
  /** Only a Lambda function can get the body of a request. */
  includesBody: boolean;
}

/** The field of the settings for each event. */
export const FUNCTION_EVENTS = {
  viewerRequestFunction: 'viewer-request',
  viewerResponseFunction: 'viewer-response',
  originRequestFunction: 'origin-request',
  originResponseFunction: 'origin-response',
} as const satisfies Record<string, EventType>;

export type FunctionField = keyof typeof FUNCTION_EVENTS;
export type EdgeFunctions = Record<FunctionField, EdgeFunction | null>;

export const FUNCTION_FIELDS = Object.keys(FUNCTION_EVENTS) as FunctionField[];

type FunctionLists = Pick<
  CacheBehavior | DefaultCacheBehavior,
  'FunctionAssociations' | 'LambdaFunctionAssociations'
>;

function functionAt(
  { FunctionAssociations, LambdaFunctionAssociations }: FunctionLists,
  event: EventType,
): EdgeFunction | null {
  const own = FunctionAssociations?.Items?.find(({ EventType }) => EventType === event);
  if (own) return { kind: 'cloudfront-function', arn: own.FunctionARN ?? '', includesBody: false };
  const lambda = LambdaFunctionAssociations?.Items?.find(({ EventType }) => EventType === event);
  if (!lambda) return null;
  return {
    kind: 'lambda',
    arn: lambda.LambdaFunctionARN ?? '',
    includesBody: lambda.IncludeBody ?? false,
  };
}

export function toEdgeFunctions(behavior: FunctionLists): EdgeFunctions {
  const entries = FUNCTION_FIELDS.map((field) => [
    field,
    functionAt(behavior, FUNCTION_EVENTS[field]),
  ]);
  return Object.fromEntries(entries) as EdgeFunctions;
}

/** Puts the entry of an event in its old place, so the others keep their order. */
function replaceEntry<Entry extends { EventType: EventType | undefined }>(
  entries: readonly Entry[] | undefined,
  event: EventType,
  entry: Entry | null,
): { Quantity: number; Items?: Entry[] } {
  const stored = entries ?? [];
  const index = stored.findIndex(({ EventType }) => EventType === event);
  const place = index < 0 ? stored.length : index;
  const others = (part: readonly Entry[]) => part.filter(({ EventType }) => EventType !== event);
  return toItemList([
    ...others(stored.slice(0, place)),
    ...(entry ? [entry] : []),
    ...others(stored.slice(place)),
  ]);
}

/** Changes what `behavior` runs at one event, and leaves the other events alone. */
export function setEdgeFunction(
  behavior: FunctionLists,
  field: FunctionField,
  edgeFunction: EdgeFunction | null,
): void {
  const event = FUNCTION_EVENTS[field];
  const own: FunctionAssociation | null =
    edgeFunction?.kind === 'cloudfront-function'
      ? { FunctionARN: edgeFunction.arn, EventType: event }
      : null;
  const lambda: LambdaFunctionAssociation | null =
    edgeFunction?.kind === 'lambda'
      ? {
          LambdaFunctionARN: edgeFunction.arn,
          EventType: event,
          IncludeBody: edgeFunction.includesBody,
        }
      : null;
  behavior.FunctionAssociations = replaceEntry(behavior.FunctionAssociations?.Items, event, own);
  behavior.LambdaFunctionAssociations = replaceEntry(
    behavior.LambdaFunctionAssociations?.Items,
    event,
    lambda,
  );
}
