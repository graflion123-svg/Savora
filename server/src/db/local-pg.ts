import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export interface LocalPgHandle {
  port: number;
  host: string;
  connectionUrl: string;
  close: () => Promise<void>;
}

const SSL_REQUEST_CODE = 80877103;
const AUTH_OK = Buffer.from([82, 0, 0, 0, 8, 0, 0, 0, 0]);
const READY_FOR_QUERY_IDLE = Buffer.from([90, 0, 0, 0, 5, 73]);

function encodeParamStatus(key: string, value: string): Buffer {
  const payload = Buffer.from(`${key}\0${value}\0`, 'utf8');
  const buf = Buffer.alloc(5 + payload.length);
  buf[0] = 83; // 'S' ParameterStatus
  buf.writeInt32BE(4 + payload.length, 1);
  payload.copy(buf, 5);
  return buf;
}

const STARTUP_RESPONSE = Buffer.concat([
  AUTH_OK,
  encodeParamStatus('server_version', '16.3'),
  encodeParamStatus('client_encoding', 'UTF8'),
  encodeParamStatus('standard_conforming_strings', 'on'),
  encodeParamStatus('DateStyle', 'ISO, MDY'),
  READY_FOR_QUERY_IDLE,
]);

/**
 * Starts an embedded PostgreSQL-compatible wire-protocol TCP server backed by PGlite.
 * Used for zero-install local development and automated Stage 1-5 integration tests.
 */
export async function startLocalPgServer(options?: {
  port?: number;
  host?: string;
  dataDir?: string;
}): Promise<LocalPgHandle> {
  const host = options?.host ?? '127.0.0.1';
  const port = options?.port ?? 5432;
  const dataDir = options?.dataDir ?? path.resolve(process.cwd(), '../.data/pgdata');

  if (dataDir !== 'memory://' && !dataDir.startsWith('memory://')) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const db = new PGlite(dataDir);
  await db.waitReady;

  // Serialize protocol execution across pooled connections since PGlite is single-instance WASM.
  let dbQueue: Promise<void> = Promise.resolve();
  const runSerialized = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = dbQueue.then(fn, fn);
    dbQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {
      // Prevent unhandled socket reset crashes when clients disconnect abruptly
    });

    let buf = Buffer.alloc(0);
    let started = false;
    let socketChain = Promise.resolve();

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      socketChain = socketChain.then(async () => {
        while (true) {
          if (!started) {
            if (buf.length < 8) break;
            const len = buf.readInt32BE(0);
            if (buf.length < len) break;

            const pkt = buf.subarray(0, len);
            buf = buf.subarray(len);

            if (len === 8 && pkt.readInt32BE(4) === SSL_REQUEST_CODE) {
              socket.write(Buffer.from('N'));
            } else {
              started = true;
              socket.write(STARTUP_RESPONSE);
            }
          } else {
            if (buf.length < 5) break;
            const len = buf.readUInt32BE(1) + 1;
            if (buf.length < len) break;

            const pkt = buf.subarray(0, len);
            buf = buf.subarray(len);
            const msgCode = pkt[0];

            // 'X' (88) Terminate
            if (msgCode === 88) {
              socket.end();
              break;
            }

            let response = Buffer.from(
              await runSerialized(() => db.execProtocolRaw(pkt, { syncToFs: true })),
            );

            // PGlite executes in single-user mode and appends ReadyForQuery ('Z') to every command.
            // Strip trailing ReadyForQuery for extended-protocol messages ('P','B','D','E','C','H')
            // so pipelined clients (Prisma/tokio-postgres) only receive 'Z' on 'Q' (81) and 'S' (83).
            if (
              msgCode !== 81 &&
              msgCode !== 83 &&
              response.length >= 6 &&
              response[response.length - 6] === 90 &&
              response[response.length - 5] === 0 &&
              response[response.length - 4] === 0 &&
              response[response.length - 3] === 0 &&
              response[response.length - 2] === 5
            ) {
              response = response.subarray(0, response.length - 6);
            }

            if (response.length > 0 && !socket.destroyed) {
              socket.write(response);
            }
          }
        }
      });
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address() as net.AddressInfo;
  const actualPort = addr.port;
  const connectionUrl = `postgresql://postgres:postgres@${host}:${actualPort}/postgres?schema=public&pgbouncer=true&connection_limit=1`;

  return {
    port: actualPort,
    host,
    connectionUrl,
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    },
  };
}

if (require.main === module) {
  const port = Number(process.env.LOCAL_PG_PORT || 5432);
  startLocalPgServer({ port })
    .then((handle) => {
      console.log(`[LocalPG] PostgreSQL wire server listening at ${handle.connectionUrl}`);
      const shutdown = async () => {
        await handle.close();
        process.exit(0);
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('[LocalPG] Failed to start:', err);
      process.exit(1);
    });
}
