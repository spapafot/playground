import {
  DeleteLifecyclePolicyCommand,
  type ECRClient,
  GetLifecyclePolicyCommand,
  type LifecyclePolicyPreviewResult,
  PutLifecyclePolicyCommand,
  StartLifecyclePolicyPreviewCommand,
  paginateGetLifecyclePolicyPreview,
} from '@aws-sdk/client-ecr';
import { withPlainErrors } from '../error-cause.js';
import { requireLoadedState } from '../loaded-state.js';

const POLICY_NOT_FOUND = 'LifecyclePolicyNotFoundException';
const PREVIEW_NOT_FOUND = 'LifecyclePolicyPreviewNotFoundException';
// The API refuses a shorter text, although a policy with one plain rule can be shorter
const MIN_POLICY_LENGTH = 100;

export interface LifecyclePreviewImage {
  digest: string;
  tags: string[];
  pushedAt: string | null;
  action: string;
  rulePriority: number | null;
}

export interface LifecyclePreview {
  /** IN_PROGRESS, COMPLETE, EXPIRED or FAILED. */
  status: string;
  images: LifecyclePreviewImage[];
}

function hasName(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/** The policy without its formatting, so that only a change of content counts as one. */
function contentOf(policy: string | null): unknown {
  return policy === null ? null : JSON.parse(policy);
}

export function toLifecyclePreviewImage(
  result: LifecyclePolicyPreviewResult,
): LifecyclePreviewImage {
  return {
    digest: result.imageDigest ?? '',
    tags: result.imageTags ?? [],
    pushedAt: result.imagePushedAt?.toISOString() ?? null,
    action: result.action?.type ?? '',
    rulePriority: result.appliedRulePriority ?? null,
  };
}

export function createLifecycleService(getClient: () => ECRClient) {
  /** The policy text, or null when the repository has none. */
  async function getLifecyclePolicy(repositoryName: string): Promise<string | null> {
    try {
      const response = await getClient().send(new GetLifecyclePolicyCommand({ repositoryName }));
      return response.lifecyclePolicyText ?? null;
    } catch (error) {
      if (hasName(error, POLICY_NOT_FOUND)) return null;
      throw error;
    }
  }

  async function requireLoadedPolicy(repositoryName: string, loaded: string | null): Promise<void> {
    const current = await getLifecyclePolicy(repositoryName);
    requireLoadedState('The lifecycle policy', contentOf(loaded), contentOf(current));
  }

  async function setLifecyclePolicy(
    repositoryName: string,
    policy: string,
    loadedPolicy: string | null,
  ): Promise<void> {
    await requireLoadedPolicy(repositoryName, loadedPolicy);
    const command = new PutLifecyclePolicyCommand({
      repositoryName,
      lifecyclePolicyText: policy.padEnd(MIN_POLICY_LENGTH),
    });
    await withPlainErrors(getClient().send(command));
  }

  async function deleteLifecyclePolicy(
    repositoryName: string,
    loadedPolicy: string | null,
  ): Promise<void> {
    await requireLoadedPolicy(repositoryName, loadedPolicy);
    await getClient().send(new DeleteLifecyclePolicyCommand({ repositoryName }));
  }

  /** Evaluates the stored policy; the result is read with getLifecyclePreview. */
  async function startLifecyclePreview(repositoryName: string): Promise<void> {
    await getClient().send(new StartLifecyclePolicyPreviewCommand({ repositoryName }));
  }

  /** The last preview of the repository, or null when none was started. */
  async function getLifecyclePreview(repositoryName: string): Promise<LifecyclePreview | null> {
    const preview: LifecyclePreview = { status: '', images: [] };
    try {
      const pages = paginateGetLifecyclePolicyPreview({ client: getClient() }, { repositoryName });
      for await (const page of pages) {
        preview.status = page.status ?? '';
        preview.images.push(...(page.previewResults ?? []).map(toLifecyclePreviewImage));
      }
    } catch (error) {
      if (hasName(error, PREVIEW_NOT_FOUND)) return null;
      throw error;
    }
    return preview;
  }

  return {
    getLifecyclePolicy,
    setLifecyclePolicy,
    deleteLifecyclePolicy,
    startLifecyclePreview,
    getLifecyclePreview,
  };
}

export type LifecycleService = ReturnType<typeof createLifecycleService>;
