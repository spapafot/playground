import { request } from '../../api/client';
import type {
  ChangeSetDetail,
  ChangeSetSummary,
  CreateChangeSetInput,
  CreatedChangeSet,
  CreateStackInput,
  DeleteStackInput,
  DriftDetection,
  ExecuteChangeSetInput,
  ExistingStackChangeSetInput,
  ResourceDrift,
  StackDetail,
  StackEvents,
  StackExport,
  StackResource,
  StackSummary,
  StoredTemplate,
  Template,
  TemplateStage,
  TemplateSummary,
  TemplateSummarySource,
  UpdateStackInput,
} from './cloudformation-types';

const API_ROOT = '/cloudformation';

function stackPath(stackId: string, suffix = ''): string {
  return `${API_ROOT}/stacks/${encodeURIComponent(stackId)}${suffix}`;
}

function changeSetPath(stackId: string, changeSetId: string, suffix = ''): string {
  return stackPath(stackId, `/change-sets/${encodeURIComponent(changeSetId)}${suffix}`);
}

export const cloudformationApi = {
  listStacks: async (): Promise<StackSummary[]> =>
    (await request<{ stacks: StackSummary[] }>(`${API_ROOT}/stacks`)).stacks,

  /** The stacks that hold a resource of a type, for example "AWS::Lambda::Function". */
  listStacksWith: async (resourceType: string): Promise<StackSummary[]> =>
    (
      await request<{ stacks: StackSummary[] }>(
        `${API_ROOT}/stacks?resourceType=${encodeURIComponent(resourceType)}`,
      )
    ).stacks,

  getStack: async (stackId: string): Promise<StackDetail> =>
    (await request<{ stack: StackDetail }>(stackPath(stackId))).stack,

  createStack: async (input: CreateStackInput): Promise<{ id: string }> =>
    (
      await request<{ stack: { id: string } }>(`${API_ROOT}/stacks`, {
        method: 'POST',
        body: input,
      })
    ).stack,

  updateStack: async (stackId: string, input: UpdateStackInput): Promise<{ id: string }> =>
    (await request<{ stack: { id: string } }>(stackPath(stackId), { method: 'PUT', body: input }))
      .stack,

  deleteStack: (stackId: string, input: DeleteStackInput): Promise<void> =>
    request<void>(stackPath(stackId, '/delete'), { method: 'POST', body: input }),

  getStackPolicy: async (stackId: string): Promise<string | null> =>
    (await request<{ policy: string | null }>(stackPath(stackId, '/policy'))).policy,

  listEvents: (stackId: string): Promise<StackEvents> =>
    request<StackEvents>(stackPath(stackId, '/events')),

  listResources: async (stackId: string): Promise<StackResource[]> =>
    (await request<{ resources: StackResource[] }>(stackPath(stackId, '/resources'))).resources,

  getTemplate: async (stackId: string, stage: TemplateStage): Promise<Template> =>
    (await request<{ template: Template }>(stackPath(stackId, `/template?stage=${stage}`)))
      .template,

  setTerminationProtection: (stackId: string, enabled: boolean): Promise<void> =>
    request<void>(stackPath(stackId, '/termination-protection'), {
      method: 'PUT',
      body: { enabled },
    }),

  cancelUpdate: (stackId: string, clientRequestToken: string): Promise<void> =>
    request<void>(stackPath(stackId, '/cancel-update'), {
      method: 'POST',
      body: { clientRequestToken },
    }),

  rollBack: (stackId: string, clientRequestToken: string): Promise<void> =>
    request<void>(stackPath(stackId, '/rollback'), {
      method: 'POST',
      body: { clientRequestToken },
    }),

  continueRollback: (
    stackId: string,
    input: { resourcesToSkip: string[]; clientRequestToken: string },
  ): Promise<void> =>
    request<void>(stackPath(stackId, '/continue-rollback'), { method: 'POST', body: input }),

  listChangeSets: async (stackId: string): Promise<ChangeSetSummary[]> =>
    (await request<{ changeSets: ChangeSetSummary[] }>(stackPath(stackId, '/change-sets')))
      .changeSets,

  getChangeSet: async (stackId: string, changeSetId: string): Promise<ChangeSetDetail> =>
    (await request<{ changeSet: ChangeSetDetail }>(changeSetPath(stackId, changeSetId))).changeSet,

  getChangeSetTemplate: async (stackId: string, changeSetId: string): Promise<Template> =>
    (
      await request<{ template: Template }>(
        changeSetPath(stackId, changeSetId, '/template?stage=Original'),
      )
    ).template,

  createChangeSet: async (
    stackId: string,
    input: ExistingStackChangeSetInput,
  ): Promise<CreatedChangeSet> =>
    (
      await request<{ changeSet: CreatedChangeSet }>(stackPath(stackId, '/change-sets'), {
        method: 'POST',
        body: input,
      })
    ).changeSet,

  /** For a stack that does not exist yet. */
  createStackChangeSet: async (
    input: CreateChangeSetInput & { stackName: string },
  ): Promise<CreatedChangeSet> =>
    (
      await request<{ changeSet: CreatedChangeSet }>(`${API_ROOT}/change-sets`, {
        method: 'POST',
        body: input,
      })
    ).changeSet,

  executeChangeSet: (
    stackId: string,
    changeSetId: string,
    input: ExecuteChangeSetInput,
  ): Promise<void> =>
    request<void>(changeSetPath(stackId, changeSetId, '/execute'), { method: 'POST', body: input }),

  deleteChangeSet: (stackId: string, changeSetId: string): Promise<void> =>
    request<void>(changeSetPath(stackId, changeSetId), { method: 'DELETE' }),

  summarizeTemplate: async (template: TemplateSummarySource): Promise<TemplateSummary> =>
    (
      await request<{ summary: TemplateSummary }>(`${API_ROOT}/template-summary`, {
        method: 'POST',
        body: { template },
      })
    ).summary,

  /** For a template that is too large to be sent with a request. */
  storeTemplate: async (input: { fileName: string; body: string }): Promise<StoredTemplate> =>
    (
      await request<{ template: StoredTemplate }>(`${API_ROOT}/templates`, {
        method: 'POST',
        body: input,
      })
    ).template,

  listExports: async (): Promise<StackExport[]> =>
    (await request<{ exports: StackExport[] }>(`${API_ROOT}/exports`)).exports,

  listImports: async (exportName: string): Promise<string[]> =>
    (
      await request<{ stackNames: string[] }>(
        `${API_ROOT}/exports/${encodeURIComponent(exportName)}/imports`,
      )
    ).stackNames,

  detectDrift: async (stackId: string): Promise<{ id: string }> =>
    (
      await request<{ detection: { id: string } }>(stackPath(stackId, '/drift-detections'), {
        method: 'POST',
      })
    ).detection,

  getDriftDetection: async (detectionId: string): Promise<DriftDetection> =>
    (
      await request<{ detection: DriftDetection }>(
        `${API_ROOT}/drift-detections/${encodeURIComponent(detectionId)}`,
      )
    ).detection,

  listResourceDrifts: async (stackId: string): Promise<ResourceDrift[]> =>
    (await request<{ resourceDrifts: ResourceDrift[] }>(stackPath(stackId, '/resource-drifts')))
      .resourceDrifts,
};
