import { ec2Paths } from '../ec2-paths';

/** Modify template (Create new version) prefills from this version; the default one when left out. */
export const CREATE_VERSION_SEARCH_PARAMS = { sourceVersion: 'sourceVersion' } as const;

/** Paths that only the launch templates area links to. */
export const launchTemplatePaths = {
  createVersionPattern: `${ec2Paths.launchTemplatePattern}/create-version`,
  createVersion: (launchTemplateId: string, options: { sourceVersion?: number } = {}) => {
    const path = `${ec2Paths.launchTemplate(launchTemplateId)}/create-version`;
    return options.sourceVersion === undefined
      ? path
      : `${path}?${CREATE_VERSION_SEARCH_PARAMS.sourceVersion}=${options.sourceVersion}`;
  },
  /** The Create Auto Scaling group wizard with this template, and its version, chosen. */
  createAutoScalingGroup: (launchTemplateId: string, version?: number) => {
    const query = new URLSearchParams({ launchTemplateId });
    if (version !== undefined) query.set('version', String(version));
    return `${ec2Paths.createAutoScalingGroup}?${query.toString()}`;
  },
};
