import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../services/registry';
import { SERVICE_ICONS, serviceIconUrl } from './service-icons';

// import.meta.dirname, because jsdom's URL class is not accepted by node's fileURLToPath
const PUBLIC_DIR = join(import.meta.dirname, '../../public');

function publicFilePath(url: string): string {
  return join(PUBLIC_DIR, url.slice(import.meta.env.BASE_URL.length));
}

describe('serviceIconUrl', () => {
  it('should point at the service file in the service-icons folder', () => {
    // Act
    const url = serviceIconUrl(SERVICE_ICONS.s3);

    // Assert
    expect(url).toBe(`${import.meta.env.BASE_URL}service-icons/s3.svg`);
  });

  it.each(serviceRegistry.map((service) => [service.id, service.icon] as const))(
    'should find the icon file of %s in the public folder',
    (_id, icon) => {
      // Act
      const file = publicFilePath(serviceIconUrl(icon));

      // Assert
      expect(existsSync(file), file).toBe(true);
    },
  );
});
