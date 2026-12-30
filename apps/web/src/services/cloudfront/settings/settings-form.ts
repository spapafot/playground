import { errorsOfChanges, reapplyFields } from '../../../utils/edited-form';
import type { DistributionSettings } from '../cloudfront-types';

const MAX_DESCRIPTION_LENGTH = 128;
export const DEFAULT_SECURITY_POLICY = 'TLSv1.2_2021';
const ALIAS_PATTERN =
  /^(?:\*\.)?(?:[a-z0-9_](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]*[a-z][a-z0-9-]*$/i;

/** The newest first, as the console lists them. */
export const SECURITY_POLICIES = [
  'TLSv1.3_2025',
  'TLSv1.2_2025',
  'TLSv1.2_2021',
  'TLSv1.2_2019',
  'TLSv1.2_2018',
  'TLSv1.1_2016',
  'TLSv1_2016',
  'TLSv1',
];

export interface SettingsValues extends Omit<DistributionSettings, 'httpVersion'> {
  isHttp2Enabled: boolean;
  isHttp3Enabled: boolean;
}

export type SettingsErrors = Partial<
  Record<'description' | 'certificateArn' | 'defaultRootObject', string>
> & {
  /** By the index of the row. */
  aliases?: Record<number, string>;
};

export function toSettingsValues({ httpVersion, ...rest }: DistributionSettings): SettingsValues {
  return {
    ...rest,
    isHttp2Enabled: httpVersion === 'http2' || httpVersion === 'http2and3',
    isHttp3Enabled: httpVersion === 'http3' || httpVersion === 'http2and3',
  };
}

function toHttpVersion({ isHttp2Enabled, isHttp3Enabled }: SettingsValues): string {
  if (isHttp2Enabled) return isHttp3Enabled ? 'http2and3' : 'http2';
  return isHttp3Enabled ? 'http3' : 'http1.1';
}

export function fromSettingsValues(values: SettingsValues): DistributionSettings {
  return {
    description: values.description,
    certificateArn: values.certificateArn,
    priceClass: values.priceClass,
    isIpv6Enabled: values.isIpv6Enabled,
    httpVersion: toHttpVersion(values),
    aliases: values.aliases.map((alias) => alias.trim()),
    defaultRootObject: values.defaultRootObject.trim(),
    minimumProtocolVersion: values.certificateArn
      ? (values.minimumProtocolVersion ?? DEFAULT_SECURITY_POLICY)
      : null,
  };
}

function aliasErrors(aliases: readonly string[], opened: readonly string[]) {
  return Object.fromEntries(
    aliases.flatMap((entry, index) => {
      const alias = entry.trim();
      if (opened.includes(entry)) return [];
      if (!alias) return [[index, 'Enter a domain name, or remove the item.']];
      if (!ALIAS_PATTERN.test(alias)) {
        return [[index, 'Enter a domain name such as www.example.com or *.example.com.']];
      }
      return aliases.findIndex((other) => other.trim() === alias) < index
        ? [[index, 'This domain name is in the list already.']]
        : [];
    }),
  );
}

export function validateSettings(
  values: SettingsValues,
  opened: SettingsValues | undefined,
): SettingsErrors {
  const rows = aliasErrors(values.aliases, opened?.aliases ?? []);
  const errors: SettingsErrors = {
    ...(values.description.length > MAX_DESCRIPTION_LENGTH && {
      description: `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`,
    }),
    ...(Object.keys(rows).length > 0 && { aliases: rows }),
    ...(values.aliases.length > 0 &&
      values.certificateArn === null && {
        certificateArn: 'Choose a certificate that covers the alternate domain names.',
      }),
    ...(values.defaultRootObject.trim().startsWith('/') && {
      defaultRootObject: 'Enter the object without a slash at the start, such as index.html.',
    }),
  };
  return errorsOfChanges(errors, values, opened, { certificateArn: ['certificateArn', 'aliases'] });
}

export function reapplySettings(
  opened: SettingsValues,
  current: SettingsValues,
  reopened: SettingsValues,
): SettingsValues {
  const removed = opened.aliases.filter((alias) => !current.aliases.includes(alias));
  const added = current.aliases.filter((alias) => !opened.aliases.includes(alias));
  return {
    ...reapplyFields(opened, current, reopened, [
      ['certificateArn', 'minimumProtocolVersion'],
      ['isHttp2Enabled', 'isHttp3Enabled'],
    ]),
    aliases: [
      ...reopened.aliases.filter((alias) => !removed.includes(alias)),
      ...added.filter((alias) => !reopened.aliases.includes(alias)),
    ],
  };
}
