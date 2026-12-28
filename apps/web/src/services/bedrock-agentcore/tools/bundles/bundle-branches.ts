import type { BundleVersionSummary } from '../tools-types';

const NO_BRANCH = 'No branch';

/** The console writes a branch with a capital first letter: "Mainline" for `mainline`. */
export function branchLabel(branchName: string): string {
  return branchName.charAt(0).toUpperCase() + branchName.slice(1);
}

/** A branch, or one of its versions. */
export interface BranchRow {
  id: string;
  /** Null for a branch. */
  parentId: string | null;
  /** The name of the branch or the ID of the version. */
  name: string;
  commitMessage: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

function toVersionRow(version: BundleVersionSummary, parentId: string): BranchRow {
  return {
    id: version.versionId,
    parentId,
    name: version.versionId,
    commitMessage: version.lineage.commitMessage,
    createdBy: version.lineage.createdByName,
    createdAt: version.versionCreatedAt,
  };
}

/** The branches in the order of their creation, each with its versions, the newest first. */
export function toBranchRows(newestFirst: readonly BundleVersionSummary[]): BranchRow[] {
  const versionsByBranch = new Map<string, BundleVersionSummary[]>();
  for (const version of newestFirst) {
    const name = version.lineage.branchName ?? NO_BRANCH;
    versionsByBranch.set(name, [...(versionsByBranch.get(name) ?? []), version]);
  }
  return [...versionsByBranch]
    .map(([name, versions]) => ({ name, versions, createdAt: versions.at(-1)?.versionCreatedAt }))
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .flatMap(({ name, versions, createdAt }) => {
      const id = `branch:${name}`;
      const branch: BranchRow = {
        id,
        parentId: null,
        name: branchLabel(name),
        commitMessage: null,
        createdBy: null,
        createdAt: createdAt ?? null,
      };
      return [branch, ...versions.map((version) => toVersionRow(version, id))];
    });
}
