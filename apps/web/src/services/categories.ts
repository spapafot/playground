/** Categories of the console's Services menu, in the console's alphabetical order. */
export const SERVICE_CATEGORIES = [
  'Analytics',
  'Application Integration',
  'Compute',
  'Containers',
  'Database',
  'Developer Tools',
  'Machine Learning',
  'Management & Governance',
  'Networking & Content Delivery',
  'Security, Identity, & Compliance',
  'Storage',
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
