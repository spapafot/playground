import { GetFlowCommand } from '@aws-sdk/client-bedrock-agent';
import {
  BedrockAgentRuntimeServiceException,
  type FlowOutputContent,
  type FlowResponseStream,
  type FlowTrace,
  InvokeFlowCommand,
} from '@aws-sdk/client-bedrock-agent-runtime';
import type { BedrockContext } from '../bedrock-context.js';
import { TEST_ALIAS_ID } from './flow-aliases-service.js';

const HTTP_BAD_REQUEST = 400;
const INPUT_NODE_TYPE = 'Input';
/** The emulator ends the message of a failed Lambda call with the debug output of its SDK. */
const DEBUG_OUTPUT_START = ' (ServiceError(';

type FlowDocument = FlowOutputContent.DocumentMember['document'];

export interface FlowValueDto {
  name: string;
  content: FlowDocument;
}

/** What went into a node and what came out of it. */
export interface FlowTraceStepDto {
  nodeName: string;
  inputs: FlowValueDto[];
  outputs: FlowValueDto[];
}

export interface FlowRunDto {
  /** One per flow output node that ran; after an iterator, one per item. */
  outputs: Array<{ nodeName: string; content: FlowDocument }>;
  /** One per node that ran, in the order in which they ran. */
  steps: FlowTraceStepDto[];
}

function documentOf(content: { document?: FlowDocument } | undefined): FlowDocument {
  return content?.document ?? null;
}

function addToSteps(steps: Map<string, FlowTraceStepDto>, trace: FlowTrace | undefined): void {
  const event = trace?.nodeInputTrace ?? trace?.nodeOutputTrace;
  if (!event?.nodeName) return;
  const step = steps.get(event.nodeName) ?? { nodeName: event.nodeName, inputs: [], outputs: [] };
  steps.set(event.nodeName, step);
  step.inputs.push(
    ...(trace?.nodeInputTrace?.fields ?? []).map((field) => ({
      name: field.nodeInputName ?? '',
      content: documentOf(field.content),
    })),
  );
  step.outputs.push(
    ...(trace?.nodeOutputTrace?.fields ?? []).map((field) => ({
      name: field.nodeOutputName ?? '',
      content: documentOf(field.content),
    })),
  );
}

export async function readFlowRun(events: AsyncIterable<FlowResponseStream>): Promise<FlowRunDto> {
  const outputs: FlowRunDto['outputs'] = [];
  const steps = new Map<string, FlowTraceStepDto>();
  for await (const { flowOutputEvent, flowTraceEvent } of events) {
    if (flowOutputEvent) {
      outputs.push({
        nodeName: flowOutputEvent.nodeName ?? '',
        content: documentOf(flowOutputEvent.content),
      });
    }
    addToSteps(steps, flowTraceEvent?.trace);
  }
  return { outputs, steps: [...steps.values()] };
}

/** An error that arrives in the event stream has no HTTP status, and it is one of the flow. */
function toRunError(error: unknown): unknown {
  if (!(error instanceof BedrockAgentRuntimeServiceException)) return error;
  error.$metadata.httpStatusCode ??= HTTP_BAD_REQUEST;
  error.message = error.message.split(DEBUG_OUTPUT_START)[0] ?? error.message;
  return error;
}

/** Runs the prepared draft: the input goes to the flow input node. */
export async function runFlow(
  context: BedrockContext,
  id: string,
  input: FlowDocument,
): Promise<FlowRunDto> {
  const { definition } = await context.agent().send(new GetFlowCommand({ flowIdentifier: id }));
  const inputNode = definition?.nodes?.find(({ type }) => type === INPUT_NODE_TYPE);
  if (!inputNode) {
    throw Object.assign(new Error('The flow has no flow input node.'), {
      name: 'ValidationException',
      $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
    });
  }
  try {
    const { responseStream } = await context.agentRuntime().send(
      new InvokeFlowCommand({
        flowIdentifier: id,
        flowAliasIdentifier: TEST_ALIAS_ID,
        enableTrace: true,
        inputs: [
          {
            nodeName: inputNode.name,
            nodeOutputName: inputNode.outputs?.[0]?.name,
            content: { document: input },
          },
        ],
      }),
    );
    return await readFlowRun(responseStream ?? (async function* () {})());
  } catch (error) {
    throw toRunError(error);
  }
}
