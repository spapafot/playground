import http from 'node:http';
import https from 'node:https';

const HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'expect',
]);

function forwardHeaders(headers) {
  const excluded = new Set(HOP_HEADERS);
  for (const header of (headers.connection ?? '').split(',')) {
    excluded.add(header.trim().toLowerCase());
  }
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !excluded.has(name)));
}

/**
 * Stream AWS requests to the fixed, local HTTPS endpoint. Preserve Host and signed headers:
 * SigV4 signs the host, path and payload, but not the transport scheme. This lets applications
 * on the host or a Compose network use HTTP without accepting the emulator's certificate.
 * Authentication and the emulator's browser restrictions remain upstream's responsibility.
 */
export function createGateway({ endpoint, ca }) {
  const target = new URL(endpoint);
  const agent = new https.Agent({ ca, keepAlive: true });
  const server = http.createServer((request, response) => {
    if (!request.url?.startsWith('/')) {
      response.writeHead(400).end();
      return;
    }

    const upstream = https.request(
      {
        hostname: target.hostname,
        port: target.port,
        // Node otherwise derives SNI from the forwarded Host (for example "playground").
        // Verify the fixed internal server's certificate against its actual localhost name.
        servername: 'localhost',
        method: request.method,
        path: request.url,
        headers: forwardHeaders(request.headers),
        agent,
      },
      (reply) => {
        response.writeHead(reply.statusCode ?? 502, forwardHeaders(reply.headers));
        reply.on('error', () => response.destroy());
        reply.pipe(response);
      },
    );

    upstream.on('error', (error) => {
      console.error(`AWS gateway upstream failure: ${error.code ?? 'connection error'}`);
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    request.on('aborted', () => upstream.destroy());
    request.on('error', () => upstream.destroy());
    response.on('close', () => {
      if (!response.writableFinished) upstream.destroy();
    });
    request.pipe(upstream);
  });
  server.on('close', () => agent.destroy());
  return server;
}
