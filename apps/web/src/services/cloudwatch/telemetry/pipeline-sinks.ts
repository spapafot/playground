import { yamlLanguage } from '@codemirror/lang-yaml';

import type { PipelineConfigurationError } from './telemetry-types';

type SyntaxTree = ReturnType<typeof yamlLanguage.parser.parse>;
type SyntaxNode = SyntaxTree['topNode'];

/**
 * The sinks the CloudWatch pipelines documentation lists: logs pipelines deliver to log groups and
 * metrics pipelines to CloudWatch metrics. The emulator saves a pipeline with any sink name, so
 * the form checks them. Processor names are checked by the emulator's validation, and source
 * names are left open because AWS keeps adding third-party sources.
 */
export const PIPELINE_SINKS: readonly string[] = ['cloudwatch_logs', 'cloudwatch_metrics'];

const PIPELINE_KEY = 'pipeline';
const SINK_KEY = 'sink';
const MAPPING_NODES = new Set(['BlockMapping', 'FlowMapping']);
const SEQUENCE_NODES = new Set(['BlockSequence', 'FlowSequence']);
const QUOTED_KEY = /^(["'])(.*)\1$/s;

function keyText(pair: SyntaxNode, text: string): string {
  const key = pair.getChild('Key');
  if (!key) return '';
  const raw = text.slice(key.from, key.to).trim();
  return raw.match(QUOTED_KEY)?.[2] ?? raw;
}

/** The value of a pair: the node after its ":". */
function pairValue(pair: SyntaxNode | null): SyntaxNode | null {
  return pair?.getChild('Key')?.nextSibling?.nextSibling ?? null;
}

function firstMapping(node: SyntaxNode | null): SyntaxNode | null {
  for (let child = node?.firstChild ?? null; child; child = child.nextSibling) {
    if (MAPPING_NODES.has(child.name)) return child;
  }
  return null;
}

function mappingPairs(mapping: SyntaxNode | null): SyntaxNode[] {
  if (!mapping || !MAPPING_NODES.has(mapping.name)) return [];
  return mapping.getChildren('Pair');
}

function findPair(mapping: SyntaxNode | null, key: string, text: string): SyntaxNode | null {
  return mappingPairs(mapping).find((pair) => keyText(pair, text) === key) ?? null;
}

function hasSyntaxError(tree: SyntaxTree): boolean {
  let found = false;
  tree.iterate({
    enter: (node) => {
      if (node.type.isError) found = true;
      return !found;
    },
  });
  return found;
}

/** The sink names of a configuration, each with the place the error list shows it at. */
function sinkNames(configuration: string): { field: string; name: string }[] {
  const tree = yamlLanguage.parser.parse(configuration);
  // A configuration that doesn't parse gets its syntax error from the emulator instead
  if (hasSyntaxError(tree)) return [];
  const root = firstMapping(tree.topNode.getChild('Document'));
  const pipeline = pairValue(findPair(root, PIPELINE_KEY, configuration));
  const sinks = pairValue(findPair(pipeline, SINK_KEY, configuration));
  if (!sinks) return [];
  if (SEQUENCE_NODES.has(sinks.name)) {
    return sinks.getChildren('Item').flatMap((item, index) =>
      mappingPairs(firstMapping(item)).map((pair) => ({
        field: `${SINK_KEY}[${index}]`,
        name: keyText(pair, configuration),
      })),
    );
  }
  return mappingPairs(sinks).map((pair) => ({
    field: SINK_KEY,
    name: keyText(pair, configuration),
  }));
}

/** One error for each sink the documentation doesn't list; none for a configuration without sinks. */
export function unknownSinkErrors(configuration: string): PipelineConfigurationError[] {
  return sinkNames(configuration)
    .filter((sink) => !PIPELINE_SINKS.includes(sink.name))
    .map((sink) => ({
      field: sink.field,
      message: `${sink.name} is not a pipeline sink. Logs pipelines send to cloudwatch_logs and metrics pipelines to cloudwatch_metrics.`,
    }));
}
