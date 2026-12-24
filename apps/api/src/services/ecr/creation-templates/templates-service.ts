import {
  CreateRepositoryCreationTemplateCommand,
  DeleteRepositoryCreationTemplateCommand,
  DescribeRepositoryCreationTemplatesCommand,
  type ECRClient,
  paginateDescribeRepositoryCreationTemplates,
  type RCTAppliedFor,
  type RepositoryCreationTemplate,
  UpdateRepositoryCreationTemplateCommand,
} from '@aws-sdk/client-ecr';
import {
  type EncryptionType,
  type TagMutability,
  toExclusionFilters,
  toSdkTagMutability,
  toTagMutability,
} from '../ecr-service.js';
import { assertLoadedState } from '../../shared/loaded-state.js';

export interface CreationTemplateInput {
  description: string;
  /** What makes ECR create a repository with the template. */
  appliedFor: RCTAppliedFor[];
  tagMutability: TagMutability;
  exclusionFilters: string[];
  encryptionType: EncryptionType;
  /** Key ARN; the AWS managed key when left out. */
  kmsKey?: string;
  /** Null for repositories without the policy. */
  repositoryPolicy: string | null;
  lifecyclePolicy: string | null;
  tags: Record<string, string>;
}

export interface CreationTemplate extends Omit<CreationTemplateInput, 'encryptionType' | 'kmsKey'> {
  /** The start of the names of the repositories it is for; ROOT for any. */
  prefix: string;
  encryptionType: string;
  kmsKey: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export function toCreationTemplate(template: RepositoryCreationTemplate): CreationTemplate {
  return {
    prefix: template.prefix ?? '',
    description: template.description ?? '',
    appliedFor: template.appliedFor ?? [],
    tagMutability: toTagMutability(template.imageTagMutability),
    exclusionFilters: toExclusionFilters(template),
    encryptionType: template.encryptionConfiguration?.encryptionType ?? 'AES256',
    kmsKey: template.encryptionConfiguration?.kmsKey ?? null,
    repositoryPolicy: template.repositoryPolicy || null,
    lifecyclePolicy: template.lifecyclePolicy || null,
    tags: Object.fromEntries(
      (template.resourceTags ?? []).map(({ Key: key, Value: value }) => [key ?? '', value ?? '']),
    ),
    createdAt: template.createdAt?.toISOString() ?? null,
    updatedAt: template.updatedAt?.toISOString() ?? null,
  };
}

/** Every setting is sent, empty when it has no value: an update keeps what it does not get. */
function toSdkTemplate(prefix: string, input: CreationTemplateInput) {
  return {
    prefix,
    description: input.description,
    appliedFor: input.appliedFor,
    ...toSdkTagMutability(input),
    encryptionConfiguration: { encryptionType: input.encryptionType, kmsKey: input.kmsKey },
    repositoryPolicy: input.repositoryPolicy ?? '',
    lifecyclePolicy: input.lifecyclePolicy ?? '',
    resourceTags: Object.entries(input.tags).map(([key, value]) => ({ Key: key, Value: value })),
  };
}

export function createTemplatesService(getClient: () => ECRClient) {
  async function listTemplates(): Promise<CreationTemplate[]> {
    const templates: CreationTemplate[] = [];
    for await (const page of paginateDescribeRepositoryCreationTemplates(
      { client: getClient() },
      {},
    )) {
      templates.push(...(page.repositoryCreationTemplates ?? []).map(toCreationTemplate));
    }
    return templates;
  }

  async function getTemplate(prefix: string): Promise<CreationTemplate> {
    const { repositoryCreationTemplates = [] } = await getClient().send(
      new DescribeRepositoryCreationTemplatesCommand({ prefixes: [prefix] }),
    );
    const [template] = repositoryCreationTemplates;
    if (!template) {
      throw Object.assign(new Error(`The creation template ${prefix} does not exist`), {
        name: 'TemplateNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    }
    return toCreationTemplate(template);
  }

  async function createTemplate(
    prefix: string,
    input: CreationTemplateInput,
  ): Promise<CreationTemplate> {
    const { repositoryCreationTemplate } = await getClient().send(
      new CreateRepositoryCreationTemplateCommand(toSdkTemplate(prefix, input)),
    );
    return toCreationTemplate(repositoryCreationTemplate ?? { prefix });
  }

  /** An update replaces every setting, so it needs the template that the page loaded. */
  async function updateTemplate(
    prefix: string,
    input: CreationTemplateInput,
    loaded: Record<string, unknown>,
  ): Promise<void> {
    assertLoadedState('The creation template', loaded, await getTemplate(prefix));
    await getClient().send(
      new UpdateRepositoryCreationTemplateCommand(toSdkTemplate(prefix, input)),
    );
  }

  async function deleteTemplate(prefix: string): Promise<void> {
    await getClient().send(new DeleteRepositoryCreationTemplateCommand({ prefix }));
  }

  return { listTemplates, getTemplate, createTemplate, updateTemplate, deleteTemplate };
}

export type TemplatesService = ReturnType<typeof createTemplatesService>;
