import { describe, expect, it } from 'vitest';

import { unknownSinkErrors } from './pipeline-sinks';

const BOGUS_MESSAGE =
  'bogus is not a pipeline sink. Logs pipelines send to cloudwatch_logs and metrics pipelines to cloudwatch_metrics.';

describe('unknownSinkErrors', () => {
  it('should accept the documented sinks', () => {
    // Arrange
    const configuration = [
      'pipeline:',
      '  source:',
      '    http: {}',
      '  sink:',
      '    - cloudwatch_logs:',
      '        log_group: "@original"',
      '    - "cloudwatch_metrics": {}',
    ].join('\n');

    // Act
    const errors = unknownSinkErrors(configuration);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should name each unknown sink of a list with its position', () => {
    // Arrange
    const configuration = [
      'pipeline:',
      '  source:',
      '    http: {}',
      '  sink:',
      '    - cloudwatch_logs: {}',
      '    - bogus: {}',
    ].join('\n');

    // Act
    const errors = unknownSinkErrors(configuration);

    // Assert
    expect(errors).toEqual([{ field: 'sink[1]', message: BOGUS_MESSAGE }]);
  });

  it('should read JSON and a sink written as a mapping', () => {
    // Arrange
    const json = JSON.stringify({ pipeline: { source: { http: {} }, sink: [{ bogus: {} }] } });
    const mapping = 'pipeline:\n  sink:\n    bogus:\n      log_group: x\n';

    // Act
    const jsonErrors = unknownSinkErrors(json);
    const mappingErrors = unknownSinkErrors(mapping);

    // Assert
    expect(jsonErrors).toEqual([{ field: 'sink[0]', message: BOGUS_MESSAGE }]);
    expect(mappingErrors).toEqual([{ field: 'sink', message: BOGUS_MESSAGE }]);
  });

  it('should leave a configuration that does not parse or has no sink to the emulator', () => {
    // Arrange
    const broken = 'pipeline:\n  sink: [bogus: {\n';
    const withoutSink = 'pipeline:\n  source:\n    http: {}\n';

    // Act
    const brokenErrors = unknownSinkErrors(broken);
    const withoutSinkErrors = unknownSinkErrors(withoutSink);

    // Assert
    expect(brokenErrors).toEqual([]);
    expect(withoutSinkErrors).toEqual([]);
  });
});
