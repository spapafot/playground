import { isS3Uri } from '../../../components/s3-location';
import { isSameValue } from '../../../utils/changed-fields';
import { newRoleUriError, type ServiceRoleChoice } from '../components/service-role';
import { resourceId } from './harness-format';
import type { HarnessSkill } from './harness-types';

export const SKILL_TYPE_LABELS: Record<HarnessSkill['type'], string> = {
  S3: 'S3',
  GIT: 'Git',
  PATH: 'Skills path (in container)',
  AWS: 'AWS Skills',
};

export interface SkillValues {
  uri: string;
  /** A stored skill of another source than Amazon S3, which the form keeps as it is. */
  kept: HarnessSkill | null;
}

export type SkillErrors = Partial<Record<'uri', string>>;

export const NEW_SKILL: SkillValues = { uri: '', kept: null };

export function skillValues(skill: HarnessSkill): SkillValues {
  return skill.type === 'S3' ? { uri: skill.uri, kept: null } : { uri: '', kept: skill };
}

export function toSkill({ uri, kept }: SkillValues): HarnessSkill {
  return kept ?? { type: 'S3', uri };
}

/**
 * One entry per skill, or undefined without an error. A skill that is `stored` has none, unless the
 * save makes a new role, which must get permission to read it.
 */
export function validateSkills(
  skills: readonly SkillValues[],
  role: ServiceRoleChoice,
  stored: readonly SkillValues[] = [],
): SkillErrors[] | undefined {
  const errors = skills.map((skill): SkillErrors => {
    const isStored = stored.some((other) => isSameValue(other, skill));
    if (skill.kept || (isStored && role.mode === 'existing')) return {};
    if (!isS3Uri(skill.uri)) {
      return { uri: 'Enter an S3 URI, such as s3://bucket/skills/my-skill/.' };
    }
    const uri = newRoleUriError(role, skill.uri);
    return uri ? { uri } : {};
  });
  return errors.some(({ uri }) => uri) ? errors : undefined;
}

/** What the role of a harness has to read. */
export function skillS3Uris(skills: readonly HarnessSkill[]): string[] {
  return skills.flatMap((skill) => (skill.type === 'S3' ? [skill.uri] : []));
}

/** The objects of a skill, as the resource of an IAM permission. */
export function skillObjectsArn(uri: string): string {
  const path = uri.replace(/^s3:\/\//, '');
  return `arn:aws:s3:::${path.includes('/') ? path : `${path}/`}*`;
}

export function skillBucketArn(uri: string): string {
  return `arn:aws:s3:::${uri.replace(/^s3:\/\//, '').split('/')[0]}`;
}

/** Where the skill is, without the folder of a Git repository. */
export function skillUrl(skill: HarnessSkill): string {
  switch (skill.type) {
    case 'S3':
      return skill.uri;
    case 'GIT':
      return skill.url;
    case 'PATH':
      return skill.path;
    case 'AWS':
      return skill.paths.length > 0 ? skill.paths.join(', ') : 'All';
  }
}

/** The API key for a private repository; null without one. */
function skillCredentials(skill: HarnessSkill): string | null {
  if (skill.type !== 'GIT' || !skill.credentialArn) return null;
  const apiKey = resourceId(skill.credentialArn);
  return skill.username ? `${apiKey}, user name ${skill.username}` : apiKey;
}

/** "S3: s3://bucket/skills/my-skill/" */
export function describeSkill(skill: HarnessSkill): string {
  const credentials = skillCredentials(skill);
  const parts = [`${SKILL_TYPE_LABELS[skill.type]}: ${skillUrl(skill)}`];
  if (skill.type === 'GIT' && skill.path) parts.push(`path ${skill.path}`);
  if (credentials) parts.push(`API key ${credentials}`);
  return parts.join(', ');
}
