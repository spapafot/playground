import { wafApi } from '../waf-api';
import { wafPaths } from '../waf-paths';
import type { AddressVersion, Scope, WafKey, WafResource } from '../waf-types';
import { ADDRESS_VERSION_LABELS, isAddress } from './addresses';

/** What a form can change of a set. */
export interface SetContent {
  description: string | null;
  /** The IP addresses or regular expressions. */
  entries: string[];
}

export interface StoredSet extends WafResource, SetContent {
  /** Null for a regex pattern set. */
  addressVersion: AddressVersion | null;
  lockToken: string;
}

export interface NewSet extends SetContent {
  name: string;
  scope: Scope;
  addressVersion: AddressVersion;
}

/** IP sets and regex pattern sets work in the same way. This is what tells them apart. */
export interface SetKind {
  collection: 'ip-sets' | 'regex-pattern-sets';
  /** In a sentence. */
  label: string;
  hasAddressVersion: boolean;
  maxEntries: number;
  paths: {
    list: string;
    create: string;
    set: (key: WafKey) => string;
    edit: (key: WafKey) => string;
  };
  texts: {
    navigation: string;
    listHeading: string;
    listDescription: string;
    tableTitle: string;
    createInList: string;
    createDescription: string;
    formTitle: string;
    formDescription?: string;
    nameLabel: string;
    namePlaceholder: string;
    nameConstraint: string;
    descriptionPlaceholder?: string;
    settingsTitle: string;
    edit: string;
    /** The heading of the entries. */
    entries: string;
    /** Where the entries have their own container on the create page. */
    entriesDescription?: string;
    entriesEditDescription: string;
    entriesLabel: string;
    entriesCount: string;
    /** One entry, in a sentence. */
    entry: string;
    entryHeader: string;
    emptyTable: string;
    entryPlaceholder: string;
    noEntries: string;
    addEntry: string;
    addEntryInTable: string;
    addDialog: string;
    addDialogLabel: string;
    addDialogDescription: string;
    addDialogConstraint?: string;
    moreEntries: (count: number) => string;
  };
  list: () => Promise<WafResource[]>;
  read: (key: WafKey) => Promise<StoredSet>;
  create: (set: NewSet) => Promise<WafResource>;
  /** `loaded` is what the page was opened with. The API keeps what others changed since then. */
  update: (key: WafKey, content: SetContent, loaded: SetContent) => Promise<void>;
  /** The entry to save. A space can be a part of a regular expression. */
  normalizeEntry: (typed: string) => string;
  findEntryError: (entry: string, version: AddressVersion | null) => string | undefined;
}

const toAddresses = ({ description, entries }: SetContent) => ({ description, addresses: entries });
const toPatterns = ({ description, entries }: SetContent) => ({ description, patterns: entries });

export const IP_SET_KIND: SetKind = {
  collection: 'ip-sets',
  label: 'IP set',
  hasAddressVersion: true,
  maxEntries: 10_000,
  paths: {
    list: wafPaths.ipSets,
    create: wafPaths.createIpSet,
    set: wafPaths.ipSet,
    edit: wafPaths.editIpSet,
  },
  texts: {
    navigation: 'IP sets',
    listHeading: 'Manage IP sets',
    listDescription:
      'An IP address set is a collection of IP addresses that can be reused across protection packs (web ACLs).',
    tableTitle: 'IP address sets',
    createInList: 'Create IP address set',
    createDescription:
      'An IP set is a reusable collection of IP addresses that you can reference in your web ACL rules. Use IP sets to allow or block requests from specific IP addresses or ranges.',
    formTitle: 'IP set',
    formDescription:
      'Name your IP set, choose where to use it, and add IP addresses in CIDR notation.',
    nameLabel: 'IP set name',
    namePlaceholder: 'my-ip-set',
    nameConstraint:
      'Must be unique. Use only alphanumeric characters, hyphens, and underscores. Maximum 128 characters.',
    descriptionPlaceholder: 'Add a description to help identify this IP set',
    settingsTitle: 'IP set settings',
    edit: 'Edit IP set',
    entries: 'IP addresses',
    entriesEditDescription: 'Add or remove IP addresses in CIDR notation.',
    entriesLabel: 'IP address (CIDR notation)',
    entriesCount: 'Number of addresses',
    entry: 'IP address',
    entryHeader: 'IP address',
    emptyTable: 'No IP addresses',
    entryPlaceholder: '198.51.100.100/32',
    noEntries: 'No IP addresses added.',
    addEntry: 'Add IP address',
    addEntryInTable: 'Add address',
    addDialog: 'Add IP address',
    addDialogLabel: 'IP address (CIDR)',
    addDialogDescription:
      'Enter an IP address in CIDR notation. The address will be added to this IP set.',
    addDialogConstraint: 'Must be in CIDR notation (e.g. 192.0.2.0/24 or 2001:db8::/32)',
    moreEntries: (count) => `You can add up to ${count} more IP addresses.`,
  },
  list: wafApi.listIpSets,
  read: async (key) => {
    const { addresses, ...ipSet } = await wafApi.getIpSet(key);
    return { ...ipSet, entries: addresses };
  },
  create: (set) => {
    const { name, scope, addressVersion } = set;
    return wafApi.createIpSet({ name, scope, addressVersion, ...toAddresses(set) });
  },
  update: (key, content, loaded) =>
    wafApi.updateIpSet(key, { ...toAddresses(content), loaded: toAddresses(loaded) }),
  normalizeEntry: (typed) => typed.trim(),
  findEntryError: (address, version) =>
    version === null || isAddress(address, version)
      ? undefined
      : `Enter an ${ADDRESS_VERSION_LABELS[version]} address in CIDR notation. The prefix length can't be 0.`,
};

export const REGEX_PATTERN_SET_KIND: SetKind = {
  collection: 'regex-pattern-sets',
  label: 'regex pattern set',
  hasAddressVersion: false,
  maxEntries: 10,
  paths: {
    list: wafPaths.regexPatternSets,
    create: wafPaths.createRegexPatternSet,
    set: wafPaths.regexPatternSet,
    edit: wafPaths.editRegexPatternSet,
  },
  texts: {
    navigation: 'Regex pattern sets',
    listHeading: 'Manage regex pattern sets',
    listDescription:
      'A regex pattern set is a collection of regular expressions that can be reused across protection packs (web ACLs).',
    tableTitle: 'Regex pattern sets',
    createInList: 'Create regex pattern set',
    createDescription:
      'A regex pattern set is a collection of regular expressions that can be reused across protection packs (web ACLs).',
    formTitle: 'Create regex pattern set',
    nameLabel: 'Regex pattern set name',
    namePlaceholder: 'Enter regex pattern set name',
    nameConstraint:
      'The name must have 1-128 characters. Valid characters: A-Z, a-z, 0-9, hyphen (-), and underscore (_).',
    settingsTitle: 'Regex pattern set settings',
    edit: 'Edit regex pattern set',
    entries: 'Regular expressions',
    entriesDescription: 'Enter the regular expressions for this regex pattern set.',
    entriesEditDescription: 'Add or remove regular expressions.',
    entriesLabel: 'Regular expression',
    entriesCount: 'Number of regular expressions',
    entry: 'regular expression',
    entryHeader: 'Regular expression',
    emptyTable: 'No regular expressions',
    entryPlaceholder: '^/admin/.*$',
    noEntries: 'No regular expressions',
    addEntry: 'Add pattern',
    addEntryInTable: 'Add pattern',
    addDialog: 'Add regular expression',
    addDialogLabel: 'Regular expression',
    addDialogDescription: 'Enter a regular expression. It will be added to this regex pattern set.',
    moreEntries: (count) => `You can add ${count} more regular expressions.`,
  },
  list: wafApi.listRegexPatternSets,
  read: async (key) => {
    const { patterns, ...set } = await wafApi.getRegexPatternSet(key);
    return { ...set, entries: patterns, addressVersion: null };
  },
  create: (set) => {
    const { name, scope } = set;
    return wafApi.createRegexPatternSet({ name, scope, ...toPatterns(set) });
  },
  update: (key, content, loaded) =>
    wafApi.updateRegexPatternSet(key, { ...toPatterns(content), loaded: toPatterns(loaded) }),
  normalizeEntry: (typed) => typed,
  // WAF knows best what it takes, and says so
  findEntryError: () => undefined,
};
