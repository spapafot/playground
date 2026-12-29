import {
  CreateIPSetCommand,
  DeleteIPSetCommand,
  GetIPSetCommand,
  type IPAddressVersion,
  type IPSet,
  type IPSetSummary,
  ListIPSetsCommand,
  type Scope,
  UpdateIPSetCommand,
} from '@aws-sdk/client-wafv2';
import { mergeList } from '../../shared/merge-edit.js';
import { saveWithLock, type LockedState } from '../save-with-lock.js';
import {
  forBothScopes,
  type GetWafClient,
  listAllPages,
  toDescriptionInput,
  toKeyInput,
  type WafKey,
  withoutMembers,
} from '../waf-common.js';
import { mergeDescription } from './merge-description.js';

export interface IpSetSummaryDto {
  id: string;
  name: string;
  arn: string;
  scope: Scope;
  description: string | null;
}

export interface CreatedIpSetDto extends IpSetSummaryDto {
  /** Changes with each save, whoever makes it. */
  lockToken: string;
}

export interface IpSetDto extends CreatedIpSetDto {
  addressVersion: IPAddressVersion;
  addresses: string[];
}

export interface CreateIpSetInput {
  name: string;
  scope: Scope;
  description: string | null;
  addressVersion: IPAddressVersion;
  addresses: string[];
}

export interface IpSetContent {
  description: string | null;
  addresses: string[];
}

export interface IpSetEdit extends IpSetContent {
  /** What the page was opened with. */
  loaded: IpSetContent;
}

function toIpSetSummary(ipSet: IPSetSummary | IPSet, scope: Scope): IpSetSummaryDto {
  return {
    id: ipSet.Id ?? '',
    name: ipSet.Name ?? '',
    arn: ipSet.ARN ?? '',
    scope,
    description: ipSet.Description || null,
  };
}

/** Adds and removes the user's addresses, and keeps those that somebody else added. */
function changeIpSet(ipSet: IPSet, subject: string, edit: IpSetEdit): IPSet {
  return {
    ...ipSet,
    Description: mergeDescription(subject, ipSet.Description, edit),
    Addresses: mergeList(subject, {
      current: ipSet.Addresses ?? [],
      edited: edit.addresses,
      loaded: edit.loaded.addresses,
    }),
  };
}

export function createIpSetsService(getClient: GetWafClient) {
  async function readIpSet(key: WafKey): Promise<LockedState<IPSet>> {
    const answer = await getClient().send(new GetIPSetCommand(toKeyInput(key)));
    return { state: answer.IPSet ?? ({} as IPSet), lockToken: answer.LockToken };
  }

  return {
    listIpSets(): Promise<IpSetSummaryDto[]> {
      return forBothScopes((scope) =>
        listAllPages(async (page) => {
          const answer = await getClient().send(new ListIPSetsCommand({ Scope: scope, ...page }));
          const items = answer.IPSets?.map((ipSet) => toIpSetSummary(ipSet, scope));
          return { items, nextMarker: answer.NextMarker };
        }),
      );
    },

    async getIpSet(key: WafKey): Promise<IpSetDto> {
      const { state, lockToken } = await readIpSet(key);
      return {
        ...toIpSetSummary(state, key.scope),
        addressVersion: state.IPAddressVersion ?? 'IPV4',
        addresses: state.Addresses ?? [],
        lockToken: lockToken ?? '',
      };
    },

    async createIpSet(input: CreateIpSetInput): Promise<CreatedIpSetDto> {
      const { Summary: summary = {} } = await getClient().send(
        new CreateIPSetCommand({
          Name: input.name,
          Scope: input.scope,
          Description: toDescriptionInput(input.description),
          IPAddressVersion: input.addressVersion,
          Addresses: input.addresses,
        }),
      );
      return { ...toIpSetSummary(summary, input.scope), lockToken: summary.LockToken ?? '' };
    },

    updateIpSet(key: WafKey, edit: IpSetEdit): Promise<void> {
      const subject = `IP set ${key.name}`;
      return saveWithLock(
        {
          subject,
          read: () => readIpSet(key),
          write: (ipSet, lockToken) => {
            const settings = withoutMembers(ipSet, ['ARN', 'IPAddressVersion']);
            return getClient().send(
              new UpdateIPSetCommand({
                ...settings,
                ...toKeyInput(key),
                Addresses: ipSet.Addresses,
                Description: toDescriptionInput(ipSet.Description),
                LockToken: lockToken,
              }),
            );
          },
        },
        (ipSet) => changeIpSet(ipSet, subject, edit),
      );
    },

    /** Refused while a rule uses it. */
    async deleteIpSet(key: WafKey): Promise<void> {
      const { lockToken } = await readIpSet(key);
      await getClient().send(new DeleteIPSetCommand({ ...toKeyInput(key), LockToken: lockToken }));
    },
  };
}

export type IpSetsService = ReturnType<typeof createIpSetsService>;
