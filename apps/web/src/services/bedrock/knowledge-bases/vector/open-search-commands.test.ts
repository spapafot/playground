import { describe, expect, it } from 'vitest';

import { openSearchCommands } from './open-search-commands';
import { EMPTY_OPEN_SEARCH_STORE } from './open-search-store';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-role';
const HEALTH = {
  endpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
  caFile: 'C:\\Users\\me\\emulator\\9297\\ca.pem',
};

describe('openSearchCommands', () => {
  it('should use the files of the emulator and what the form knows', () => {
    // Act
    const [environment, , index, access] = openSearchCommands({
      health: HEALTH,
      store: {
        collectionArn: ' arn:aws:aoss:us-east-1:000000000000:collection/abc123 ',
        indexName: "hr's",
        vectorField: 'v',
        textField: 't',
        metadataField: 'm',
      },
      dimension: 512,
      roleArn: ROLE_ARN,
    });

    // Assert
    expect(environment?.command.split('\n')).toEqual([
      "export AWS_CONFIG_FILE='C:\\Users\\me\\emulator\\9297\\config'",
      "export AWS_SHARED_CREDENTIALS_FILE='C:\\Users\\me\\emulator\\9297\\emulator_credentials'",
      "export AWS_CA_BUNDLE='C:\\Users\\me\\emulator\\9297\\ca.pem'",
      'export AWS_ENDPOINT_URL=https://127.0.0.1:9297',
      'export AWS_REGION=us-east-1',
    ]);
    expect(index?.command).toContain(`--id abc123 --index-name 'hr'\\''s'`);
    expect(index?.command).toContain('"v":{"type":"knn_vector","dimension":512');
    expect(index?.command).toContain('"t":{"type":"text"},"m":{"type":"text","index":false}');
    expect(access?.command).toContain(`"Principal":["${ROLE_ARN}"]`);
  });

  it('should fill in examples for what is not entered yet', () => {
    // Act
    const [environment, , index] = openSearchCommands({
      health: undefined,
      store: EMPTY_OPEN_SEARCH_STORE,
      dimension: null,
      roleArn: ROLE_ARN,
    });

    // Assert
    expect(environment?.command).toBe('export AWS_REGION=us-east-1');
    expect(index?.command).toContain("--id COLLECTION_ID --index-name 'my-index'");
    expect(index?.command).toContain('"embeddings":{"type":"knn_vector","dimension":1024');
  });
});
