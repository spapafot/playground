import { EC2_BASE_PATH } from '../ec2-paths';

const DEDICATED_HOSTS_PATH = `${EC2_BASE_PATH}/dedicated-hosts`;

export const dedicatedHostPaths = {
  list: DEDICATED_HOSTS_PATH,
  allocate: `${DEDICATED_HOSTS_PATH}/allocate`,
  detailPattern: `${DEDICATED_HOSTS_PATH}/:hostId`,
  detail: (hostId: string) => `${DEDICATED_HOSTS_PATH}/${encodeURIComponent(hostId)}`,
};
