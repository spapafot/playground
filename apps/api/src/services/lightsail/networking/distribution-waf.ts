import type { WafConfig, WafResponseInspection, WafRule } from '@aws-sdk/client-lightsail';

export interface WafResponseCodes {
  successCodes: number[];
  failureCodes: number[];
}

/** Account takeover prevention: where the application takes its logins. */
export interface WafLoginSettings {
  loginPath: string | null;
  /** JSON or FORM_ENCODED. */
  payloadType: string | null;
  usernameField: string | null;
  passwordField: string | null;
  responseInspection: WafResponseCodes | null;
}

/** Account creation fraud prevention: where the application takes new accounts. */
export interface WafSignUpSettings {
  registrationPagePath: string | null;
  creationPath: string | null;
  payloadType: string | null;
  responseInspection: WafResponseCodes | null;
}

export interface WafRuleGroup {
  /** For example AWSManagedRulesCommonRuleSet. */
  name: string;
  atpConfig: WafLoginSettings | null;
  acfpConfig: WafSignUpSettings | null;
  /** COMMON or TARGETED. */
  botControlConfig: { inspectionLevel: string | null } | null;
}

export interface DistributionWaf {
  isEnabled: boolean;
  /** The rule groups that are on. */
  ruleGroups: WafRuleGroup[];
}

function toResponseCodes(inspection: WafResponseInspection | undefined): WafResponseCodes | null {
  if (!inspection) return null;
  return {
    successCodes: inspection.successCodes ?? [],
    failureCodes: inspection.failureCodes ?? [],
  };
}

export function toWafRuleGroup(rule: WafRule): WafRuleGroup {
  const { atpConfig, acfpConfig, botControlConfig } = rule;
  return {
    name: rule.name ?? '',
    atpConfig: atpConfig
      ? {
          loginPath: atpConfig.loginPath ?? null,
          payloadType: atpConfig.payloadType ?? null,
          usernameField: atpConfig.usernameField ?? null,
          passwordField: atpConfig.passwordField ?? null,
          responseInspection: toResponseCodes(atpConfig.responseInspection),
        }
      : null,
    acfpConfig: acfpConfig
      ? {
          registrationPagePath: acfpConfig.registrationPagePath ?? null,
          creationPath: acfpConfig.creationPath ?? null,
          payloadType: acfpConfig.payloadType ?? null,
          responseInspection: toResponseCodes(acfpConfig.responseInspection),
        }
      : null,
    botControlConfig: botControlConfig
      ? { inspectionLevel: botControlConfig.inspectionLevel ?? null }
      : null,
  };
}

export function toDistributionWaf(waf: WafConfig | undefined): DistributionWaf {
  return {
    isEnabled: waf?.isWafEnabled ?? false,
    ruleGroups: (waf?.wafRules ?? []).map(toWafRuleGroup),
  };
}
