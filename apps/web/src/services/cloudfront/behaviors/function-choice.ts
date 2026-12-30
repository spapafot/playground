import type { FieldTexts } from '../../../utils/edited-form';
import type { EdgeFunction, FunctionField } from '../cloudfront-types';

const NO_FUNCTION = 'none';
/** Lambda@Edge takes a version, no alias and not the function itself. */
const LAMBDA_VERSION_ARN = /^arn:[^:]+:lambda:[^:]+:\d{12}:function:[A-Za-z0-9_-]+:\d+$/;

export interface FunctionChoice {
  kind: EdgeFunction['kind'] | typeof NO_FUNCTION;
  arn: string;
  includesBody: boolean;
}

type FunctionChoices = Record<FunctionField, FunctionChoice>;

export const FUNCTION_KIND_LABELS: Readonly<Record<FunctionChoice['kind'], string>> = {
  none: 'No association',
  'cloudfront-function': 'CloudFront Functions',
  lambda: 'Lambda@Edge',
};

export const EVENT_LABELS: Readonly<Record<FunctionField, string>> = {
  viewerRequestFunction: 'Viewer request',
  viewerResponseFunction: 'Viewer response',
  originRequestFunction: 'Origin request',
  originResponseFunction: 'Origin response',
};
export const FUNCTION_FIELDS = Object.keys(EVENT_LABELS) as FunctionField[];
export const VIEWER_FUNCTION_FIELDS = [
  'viewerRequestFunction',
  'viewerResponseFunction',
] as const satisfies readonly FunctionField[];

const NO_CHOICE: FunctionChoice = { kind: NO_FUNCTION, arn: '', includesBody: false };

export const NO_FUNCTIONS: FunctionChoices = {
  viewerRequestFunction: NO_CHOICE,
  viewerResponseFunction: NO_CHOICE,
  originRequestFunction: NO_CHOICE,
  originResponseFunction: NO_CHOICE,
};

export function isViewerEvent(field: FunctionField): boolean {
  return VIEWER_FUNCTION_FIELDS.some((viewerField) => viewerField === field);
}

export function toFunctionChoices(
  functions: Record<FunctionField, EdgeFunction | null>,
): FunctionChoices {
  const { viewerRequestFunction, viewerResponseFunction } = functions;
  const { originRequestFunction, originResponseFunction } = functions;
  return {
    viewerRequestFunction: viewerRequestFunction ?? NO_CHOICE,
    viewerResponseFunction: viewerResponseFunction ?? NO_CHOICE,
    originRequestFunction: originRequestFunction ?? NO_CHOICE,
    originResponseFunction: originResponseFunction ?? NO_CHOICE,
  };
}

function toEdgeFunction({ kind, arn, includesBody }: FunctionChoice): EdgeFunction | null {
  return kind === NO_FUNCTION ? null : { kind, arn: arn.trim(), includesBody };
}

export function fromFunctionChoices(
  choices: FunctionChoices,
): Record<FunctionField, EdgeFunction | null> {
  return {
    viewerRequestFunction: toEdgeFunction(choices.viewerRequestFunction),
    viewerResponseFunction: toEdgeFunction(choices.viewerResponseFunction),
    originRequestFunction: toEdgeFunction(choices.originRequestFunction),
    originResponseFunction: toEdgeFunction(choices.originResponseFunction),
  };
}

/** The last part of an ARN such as arn:aws:cloudfront::000000000000:function/rewrite. */
export function functionNameOf(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

function describeFunction({ kind, arn, includesBody }: FunctionChoice): string {
  switch (kind) {
    case 'none':
      return FUNCTION_KIND_LABELS.none;
    case 'cloudfront-function':
      return `CloudFront function ${functionNameOf(arn)}`;
    case 'lambda':
      return `${FUNCTION_KIND_LABELS.lambda} ${arn}${includesBody ? ', with the body' : ''}`;
  }
}

export function describeFunctions(choices: FunctionChoices): FieldTexts {
  return Object.fromEntries(
    FUNCTION_FIELDS.map((field) => [EVENT_LABELS[field], describeFunction(choices[field])]),
  );
}

function functionError({ kind, arn }: FunctionChoice): string | undefined {
  if (kind === 'cloudfront-function' && !arn) return 'Choose a function.';
  if (kind === 'lambda' && !LAMBDA_VERSION_ARN.test(arn.trim())) {
    return 'Enter the ARN of a version of a Lambda function. It ends with the number of the version.';
  }
  return undefined;
}

export function functionErrors(choices: FunctionChoices): Partial<Record<FunctionField, string>> {
  const errors: Partial<Record<FunctionField, string>> = {};
  for (const field of FUNCTION_FIELDS) {
    const error = functionError(choices[field]);
    if (error) errors[field] = error;
  }
  const kinds = VIEWER_FUNCTION_FIELDS.map((field) => choices[field].kind);
  if (kinds.includes('cloudfront-function') && kinds.includes('lambda')) {
    errors.viewerResponseFunction ??=
      'Choose the same type for both viewer events. AWS takes no mix of CloudFront Functions and Lambda@Edge there.';
  }
  return errors;
}
