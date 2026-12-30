import type { DistributionConfig, ViewerCertificate } from '@aws-sdk/client-cloudfront';
import { forChangedFields, toItemList } from '../merge-changes.js';

/** The settings of the General tab. */
export interface DistributionSettings {
  description: string;
  aliases: string[];
  /** The ARN of an ACM certificate or the ID of one of IAM. Null for CloudFront's own. */
  certificateArn: string | null;
  /** Only with a certificate of the user: CloudFront sets it for its own. */
  minimumProtocolVersion: string | null;
  httpVersion: string;
  defaultRootObject: string;
  priceClass: string;
  isIpv6Enabled: boolean;
}

const DEFAULT_HTTP_VERSION = 'http2';
const DEFAULT_PRICE_CLASS = 'PriceClass_All';
const DEFAULT_MINIMUM_PROTOCOL = 'TLSv1.2_2021';

export function toSettings(config: DistributionConfig): DistributionSettings {
  const certificate = config.ViewerCertificate;
  const certificateArn = certificate?.ACMCertificateArn ?? certificate?.IAMCertificateId ?? null;
  return {
    description: config.Comment ?? '',
    aliases: config.Aliases?.Items ?? [],
    certificateArn,
    minimumProtocolVersion: certificateArn ? (certificate?.MinimumProtocolVersion ?? null) : null,
    httpVersion: config.HttpVersion ?? DEFAULT_HTTP_VERSION,
    defaultRootObject: config.DefaultRootObject ?? '',
    priceClass: config.PriceClass ?? DEFAULT_PRICE_CLASS,
    isIpv6Enabled: config.IsIPV6Enabled ?? false,
  };
}

function toCertificate(
  stored: ViewerCertificate | undefined,
  { certificateArn, minimumProtocolVersion }: DistributionSettings,
): ViewerCertificate {
  if (!certificateArn) return { CloudFrontDefaultCertificate: true };
  const isStored = [stored?.ACMCertificateArn, stored?.IAMCertificateId].includes(certificateArn);
  const MinimumProtocolVersion = (minimumProtocolVersion ??
    DEFAULT_MINIMUM_PROTOCOL) as ViewerCertificate['MinimumProtocolVersion'];
  if (isStored) return { ...stored, MinimumProtocolVersion };
  return {
    ACMCertificateArn: certificateArn,
    // Dedicated IP addresses stay for a distribution that has them
    SSLSupportMethod: stored?.CloudFrontDefaultCertificate
      ? 'sni-only'
      : (stored?.SSLSupportMethod ?? 'sni-only'),
    MinimumProtocolVersion,
  };
}

/** The configuration with these settings. What didn't change stays as CloudFront answered it. */
export function applySettings(
  config: DistributionConfig,
  settings: DistributionSettings,
): DistributionConfig {
  const next: DistributionConfig = { ...config };
  const setCertificate = () => {
    next.ViewerCertificate = toCertificate(config.ViewerCertificate, settings);
  };
  forChangedFields(toSettings(config), settings, {
    description: () => (next.Comment = settings.description),
    aliases: () => (next.Aliases = toItemList(settings.aliases)),
    certificateArn: setCertificate,
    minimumProtocolVersion: setCertificate,
    httpVersion: () => (next.HttpVersion = settings.httpVersion as typeof next.HttpVersion),
    defaultRootObject: () => (next.DefaultRootObject = settings.defaultRootObject),
    priceClass: () => (next.PriceClass = settings.priceClass as typeof next.PriceClass),
    isIpv6Enabled: () => (next.IsIPV6Enabled = settings.isIpv6Enabled),
  });
  return next;
}
