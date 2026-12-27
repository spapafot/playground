export const LIGHTSAIL_BASE_PATH = '/lightsail';

/** Detail pages keep their tab in ?tab=, as ECR does. */
export const TAB_SEARCH_PARAM = 'tab';
/** Create forms that start from a snapshot take its name in ?snapshot=. */
export const SNAPSHOT_SEARCH_PARAM = 'snapshot';

const INSTANCES = `${LIGHTSAIL_BASE_PATH}/instances`;
const CONTAINERS = `${LIGHTSAIL_BASE_PATH}/containers`;
const DATABASES = `${LIGHTSAIL_BASE_PATH}/databases`;
// Resources without a side nav item of their own sit under the item that lists them, so the
// shell (which matches nav hrefs by path prefix) highlights Networking, Storage or Instances
const NETWORKING = `${LIGHTSAIL_BASE_PATH}/networking`;
const STORAGE = `${LIGHTSAIL_BASE_PATH}/storage`;
const STATIC_IPS = `${NETWORKING}/static-ips`;
const LOAD_BALANCERS = `${NETWORKING}/load-balancers`;
const DISTRIBUTIONS = `${NETWORKING}/distributions`;
const BUCKETS = `${STORAGE}/buckets`;
const DISKS = `${STORAGE}/disks`;
const DOMAINS = `${LIGHTSAIL_BASE_PATH}/domains`;
const CERTIFICATES = `${LIGHTSAIL_BASE_PATH}/certificates`;

// Names are letters, digits, hyphens and dots, but every value is one URL-encoded segment
function resourcePath(base: string, name: string, tab?: string): string {
  const path = `${base}/${encodeURIComponent(name)}`;
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

function createPath(base: string, snapshotName?: string): string {
  const path = `${base}/create`;
  return snapshotName
    ? `${path}?${SNAPSHOT_SEARCH_PARAM}=${encodeURIComponent(snapshotName)}`
    : path;
}

/**
 * Every Lightsail page (docs/screens/lightsail.md "Playground routes"). "...Pattern" members are
 * react-router patterns; the functions build links. "create" routes come before ":name" ones.
 */
export const lightsailPaths = {
  gettingStarted: `${LIGHTSAIL_BASE_PATH}/getting-started`,

  instances: INSTANCES,
  createInstance: createPath(INSTANCES),
  createInstanceFrom: (snapshotName: string) => createPath(INSTANCES, snapshotName),
  instancePattern: `${INSTANCES}/:name`,
  instance: (name: string, tab?: string) => resourcePath(INSTANCES, name, tab),
  networkingTypePattern: `${INSTANCES}/:name/networking-type`,
  networkingType: (name: string) => `${resourcePath(INSTANCES, name)}/networking-type`,
  // A static segment under instances: its route is registered before :name
  sshKeys: `${INSTANCES}/ssh-keys`,

  containers: CONTAINERS,
  createContainerService: createPath(CONTAINERS),
  containerServicePattern: `${CONTAINERS}/:name`,
  containerService: (name: string, tab?: string) => resourcePath(CONTAINERS, name, tab),

  databases: DATABASES,
  createDatabase: createPath(DATABASES),
  createDatabaseFrom: (snapshotName: string) => createPath(DATABASES, snapshotName),
  databasePattern: `${DATABASES}/:name`,
  database: (name: string, tab?: string) => resourcePath(DATABASES, name, tab),

  networking: NETWORKING,
  createStaticIp: createPath(STATIC_IPS),
  staticIpPattern: `${STATIC_IPS}/:name`,
  staticIp: (name: string, tab?: string) => resourcePath(STATIC_IPS, name, tab),
  createLoadBalancer: createPath(LOAD_BALANCERS),
  loadBalancerPattern: `${LOAD_BALANCERS}/:name`,
  loadBalancer: (name: string, tab?: string) => resourcePath(LOAD_BALANCERS, name, tab),
  createDistribution: createPath(DISTRIBUTIONS),
  distributionPattern: `${DISTRIBUTIONS}/:name`,
  distribution: (name: string, tab?: string) => resourcePath(DISTRIBUTIONS, name, tab),

  storage: STORAGE,
  createBucket: createPath(BUCKETS),
  bucketPattern: `${BUCKETS}/:name`,
  bucket: (name: string, tab?: string) => resourcePath(BUCKETS, name, tab),
  createDisk: createPath(DISKS),
  createDiskFrom: (snapshotName: string) => createPath(DISKS, snapshotName),
  diskPattern: `${DISKS}/:name`,
  disk: (name: string, tab?: string) => resourcePath(DISKS, name, tab),

  domains: DOMAINS,
  createDomain: createPath(DOMAINS),
  domainPattern: `${DOMAINS}/:name`,
  domain: (name: string, tab?: string) => resourcePath(DOMAINS, name, tab),

  snapshots: `${LIGHTSAIL_BASE_PATH}/snapshots`,
  webAddresses: `${LIGHTSAIL_BASE_PATH}/web-addresses`,
  certificates: CERTIFICATES,
  createCertificate: createPath(CERTIFICATES),
  exports: `${LIGHTSAIL_BASE_PATH}/exports`,
  notifications: `${LIGHTSAIL_BASE_PATH}/notifications`,
};
