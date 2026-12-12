import http from 'node:http';

const request = http.get(
  `http://127.0.0.1:${process.env.API_PORT ?? 8787}/api/health`,
  { timeout: 6000 },
  (response) => {
    let body = '';
    response.setEncoding('utf8');
    response.on('data', (chunk) => {
      body += chunk;
    });
    response.on('end', () => {
      try {
        process.exit(
          response.statusCode === 200 && JSON.parse(body).status === 'connected' ? 0 : 1,
        );
      } catch {
        process.exit(1);
      }
    });
    response.on('error', () => process.exit(1));
  },
);
request.on('timeout', () => request.destroy(new Error('Health check timed out')));
request.on('error', () => process.exit(1));
