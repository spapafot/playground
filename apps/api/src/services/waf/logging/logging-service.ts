import {
  DeleteLoggingConfigurationCommand,
  type FieldToMatch,
  GetLoggingConfigurationCommand,
  type LoggingConfiguration,
  type LoggingFilter,
  PutLoggingConfigurationCommand,
} from '@aws-sdk/client-wafv2';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { type Edit, mergeEdit, mergeList } from '../../shared/merge-edit.js';
import { fromWafJson, toWafJson, type WafJson } from '../rule-json.js';
import { type GetWafClient, isNonexistentItem, type WafKey } from '../waf-common.js';
import { readWebAcl, webAclSubject } from '../web-acls/web-acl-store.js';

/** Where the logs of a web ACL go and what is in them, in the JSON form of AWS. */
export interface LoggingDto {
  /** A log group, a bucket or a Firehose stream. */
  destinationArn: string;
  redactedFields: WafJson[];
  /** Null when every request is logged. */
  filter: WafJson | null;
}

export interface LoggingEdit {
  settings: Partial<LoggingDto>;
  /** What the form was opened with; null when logging was off. */
  loaded: LoggingDto | null;
}

function toLogging(configuration: LoggingConfiguration): LoggingDto {
  return {
    destinationArn: configuration.LogDestinationConfigs?.[0] ?? '',
    redactedFields: (configuration.RedactedFields ?? []).map((field) => toWafJson(field)),
    filter: configuration.LoggingFilter ? toWafJson(configuration.LoggingFilter) : null,
  };
}

const NO_LOGGING: LoggingDto = { destinationArn: '', redactedFields: [], filter: null };

/** The redacted fields are independent entries, so one that was added elsewhere stays. */
function mergeRedactedFields(subject: string, edit: Edit<LoggingDto>): WafJson[] {
  const toTexts = ({ redactedFields }: LoggingDto) =>
    redactedFields.map((field) => JSON.stringify(field));
  const texts = mergeList(subject, {
    current: toTexts(edit.current),
    edited: toTexts(edit.edited),
    loaded: toTexts(edit.loaded ?? NO_LOGGING),
  });
  return texts.map((text) => JSON.parse(text) as WafJson);
}

/** `edit` on top of the configuration as it is now, with every member that no form shows. */
export function applyLoggingEdit(
  subject: string,
  configuration: LoggingConfiguration | null,
  { settings, loaded }: LoggingEdit,
): Omit<LoggingConfiguration, 'ResourceArn'> {
  // It was turned on or off elsewhere, and the save would take that back
  if ((configuration === null) !== (loaded === null)) throw changedSinceOpenedError(subject);
  const before = loaded ?? NO_LOGGING;
  const edit = {
    current: configuration ? toLogging(configuration) : NO_LOGGING,
    edited: { ...before, ...settings },
    loaded: before,
  };
  const { destinationArn, filter } = mergeEdit(subject, edit, {
    units: ['destinationArn', 'filter'],
  });
  const redactedFields = mergeRedactedFields(subject, edit);
  return {
    ...configuration,
    LogDestinationConfigs:
      destinationArn === edit.current.destinationArn
        ? configuration?.LogDestinationConfigs
        : [destinationArn],
    RedactedFields:
      redactedFields.length > 0
        ? redactedFields.map((field) => fromWafJson<FieldToMatch>(field))
        : undefined,
    LoggingFilter: filter ? fromWafJson<LoggingFilter>(filter) : undefined,
  };
}

/** The logging that the user of the web ACL set up. Security Lake has a scope of its own. */
export function createLoggingService(waf: GetWafClient) {
  async function readArn(key: WafKey): Promise<string> {
    return (await readWebAcl(waf, key)).state.ARN ?? '';
  }

  async function readConfiguration(arn: string): Promise<LoggingConfiguration | null> {
    try {
      const answer = await waf().send(new GetLoggingConfigurationCommand({ ResourceArn: arn }));
      return answer.LoggingConfiguration ?? null;
    } catch (error) {
      if (isNonexistentItem(error)) return null;
      throw error;
    }
  }

  return {
    /** Null when logging is off. */
    async getLogging(key: WafKey): Promise<LoggingDto | null> {
      const configuration = await readConfiguration(await readArn(key));
      return configuration && toLogging(configuration);
    },

    /** WAF has no lock token for this, so the save compares with a read right before it. */
    async saveLogging(key: WafKey, edit: LoggingEdit): Promise<void> {
      const arn = await readArn(key);
      const configuration = applyLoggingEdit(
        `The logging of ${webAclSubject(key)}`,
        await readConfiguration(arn),
        edit,
      );
      await waf().send(
        new PutLoggingConfigurationCommand({
          LoggingConfiguration: { ...configuration, ResourceArn: arn },
        }),
      );
    },

    async disableLogging(key: WafKey): Promise<void> {
      const arn = await readArn(key);
      try {
        await waf().send(new DeleteLoggingConfigurationCommand({ ResourceArn: arn }));
      } catch (error) {
        // Turned off elsewhere already
        if (!isNonexistentItem(error)) throw error;
      }
    },
  };
}
