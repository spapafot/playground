import { isSameValue } from '../../../utils/changed-fields';
import { resourceId } from './harness-format';
import type { HarnessSkill } from './harness-types';

export type SkillType = HarnessSkill['type'];

export const SKILL_TYPE_LABELS: Record<SkillType, string> = {
  S3: 'Amazon S3',
  GIT: 'Git repository',
  PATH: 'Path in the runtime',
  AWS: 'AWS skills',
};

const S3_URI_PATTERN = /^s3:\/\/[^/]+/;
const REPOSITORY_URL_PATTERN = /^https:\/\/[^#@\s]+$/;
const API_KEY_ARN_PATTERN = /^arn:.+\/apikeycredentialprovider\/.+$/;
const UNSUPPORTED_WILDCARD_PATTERN = /[?[\]]/;

export interface SkillValues {
  type: SkillType;
  uri: string;
  url: string;
  repositoryPath: string;
  /** Empty for a public repository. */
  credentialArn: string;
  username: string;
  path: string;
  /** One per line. */
  awsPaths: string;
}

export type SkillErrors = Partial<
  Record<'uri' | 'url' | 'credentialArn' | 'path' | 'awsPaths', string>
>;

export const NEW_SKILL: SkillValues = {
  type: 'S3',
  uri: '',
  url: '',
  repositoryPath: '',
  credentialArn: '',
  username: '',
  path: '',
  awsPaths: '',
};

export function skillValues(skill: HarnessSkill): SkillValues {
  const { type } = skill;
  switch (type) {
    case 'S3':
      return { ...NEW_SKILL, type, uri: skill.uri };
    case 'GIT':
      return {
        ...NEW_SKILL,
        type,
        url: skill.url,
        repositoryPath: skill.path ?? '',
        credentialArn: skill.credentialArn ?? '',
        username: skill.username ?? '',
      };
    case 'PATH':
      return { ...NEW_SKILL, type, path: skill.path };
    case 'AWS':
      return { ...NEW_SKILL, type, awsPaths: skill.paths.join('\n') };
  }
}

export function toSkill(values: SkillValues): HarnessSkill {
  const { type } = values;
  switch (type) {
    case 'S3':
      return { type, uri: values.uri };
    case 'GIT':
      return {
        type,
        url: values.url,
        path: values.repositoryPath || null,
        credentialArn: values.credentialArn || null,
        // The service keeps a user name only beside a credential
        username: (values.credentialArn && values.username) || null,
      };
    case 'PATH':
      return { type, path: values.path };
    case 'AWS':
      return { type, paths: values.awsPaths.split('\n').filter((path) => path.trim()) };
  }
}

function skillErrors(values: SkillValues): SkillErrors {
  switch (values.type) {
    case 'S3':
      return S3_URI_PATTERN.test(values.uri)
        ? {}
        : { uri: 'Enter an S3 URI, such as s3://bucket/skills/my-skill/.' };
    case 'GIT':
      return {
        ...(REPOSITORY_URL_PATTERN.test(values.url)
          ? {}
          : { url: 'Enter an https:// URL without a user name or a branch.' }),
        ...(!values.credentialArn || API_KEY_ARN_PATTERN.test(values.credentialArn)
          ? {}
          : { credentialArn: 'Choose an API key or enter its ARN.' }),
      };
    case 'PATH':
      return values.path ? {} : { path: 'Enter a path.' };
    case 'AWS':
      return UNSUPPORTED_WILDCARD_PATTERN.test(values.awsPaths)
        ? { awsPaths: 'Use only an asterisk (*) as a wildcard.' }
        : {};
  }
}

/** One entry per skill, or undefined without an error. A skill that is `stored` has none. */
export function validateSkills(
  skills: readonly SkillValues[],
  stored: readonly SkillValues[] = [],
): SkillErrors[] | undefined {
  const errors = skills.map((skill) =>
    stored.some((other) => isSameValue(other, skill)) ? {} : skillErrors(skill),
  );
  return errors.some((entry) => Object.keys(entry).length > 0) ? errors : undefined;
}

export function skillLocation(skill: HarnessSkill): string {
  switch (skill.type) {
    case 'S3':
      return skill.uri;
    case 'GIT':
      return skill.path ? `${skill.url}, path ${skill.path}` : skill.url;
    case 'PATH':
      return skill.path;
    case 'AWS':
      return skill.paths.length > 0 ? skill.paths.join(', ') : 'All';
  }
}

/** The API key for a private repository; null without one. */
export function skillCredentials(skill: HarnessSkill): string | null {
  if (skill.type !== 'GIT' || !skill.credentialArn) return null;
  const apiKey = resourceId(skill.credentialArn);
  return skill.username ? `${apiKey}, user name ${skill.username}` : apiKey;
}

/** "Amazon S3: s3://bucket/skills/my-skill/" */
export function describeSkill(skill: HarnessSkill): string {
  const credentials = skillCredentials(skill);
  const text = `${SKILL_TYPE_LABELS[skill.type]}: ${skillLocation(skill)}`;
  return credentials ? `${text}, API key ${credentials}` : text;
}
