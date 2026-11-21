import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export class ConfigurationError extends Error {}

const defaultEnvFile = fileURLToPath(new URL('../../.env', import.meta.url));

function parsePort(value, name, errors) {
  const port = Number(value);
  if (!/^\d+$/.test(value ?? '') || port < 1 || port > 65535) {
    errors.push(name + ' must be an integer from 1 to 65535.');
  }
  return port;
}

function databaseSettings(env, errors) {
  let connection;
  if (env.DATABASE_URL?.trim()) {
    try {
      const url = new URL(env.DATABASE_URL);
      if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
          !url.hostname || !url.username || !url.password || url.pathname.length < 2) {
        throw new Error();
      }
      for (const key of url.searchParams.keys()) {
        if (key.toLowerCase().startsWith('ssl') && key !== 'sslmode') {
          errors.push('Use PGSSL_MODE and PGSSL_CA_FILE for DATABASE_URL TLS options.');
          break;
        }
      }
      const urlMode = url.searchParams.get('sslmode');
      if (urlMode && !['require', 'verify-full', env.PGSSL_MODE].includes(urlMode)) {
        errors.push('DATABASE_URL sslmode must be require or verify-full. Set PGSSL_MODE=disable for local plaintext connections.');
      }
      url.searchParams.delete('sslmode');
      connection = { connectionString: url.toString() };
    } catch {
      errors.push('DATABASE_URL must be a PostgreSQL URL with a host, database, user and password.');
    }
  } else {
    const required = ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD'];
    if (required.some((key) => !env[key]?.trim())) {
      errors.push('Set DATABASE_URL or all of PGHOST, PGDATABASE, PGUSER and PGPASSWORD.');
    }
    connection = {
      host: env.PGHOST,
      port: parsePort(env.PGPORT ?? '5432', 'PGPORT', errors),
      database: env.PGDATABASE,
      user: env.PGUSER,
      password: env.PGPASSWORD,
    };
  }

  const sslMode = env.PGSSL_MODE ?? 'verify-full';
  if (!['verify-full', 'disable'].includes(sslMode)) {
    errors.push('PGSSL_MODE must be verify-full or disable.');
  }
  return { ...connection, ssl: sslMode === 'disable' ? false : { rejectUnauthorized: true } };
}

export function loadConfig({ server = true } = {}) {
  const result = dotenv.config({
    path: process.env.HEALTHORA_ENV_FILE ?? defaultEnvFile,
    quiet: true,
  });
  if (result.error && result.error.code !== 'ENOENT') {
    throw new ConfigurationError('The backend environment file could not be read.');
  }

  const env = process.env;
  const errors = [];
  const database = databaseSettings(env, errors);
  const port = server ? parsePort(env.PORT, 'PORT', errors) : undefined;
  const firebaseProjectId = server ? env.FIREBASE_PROJECT_ID?.trim() : undefined;
  if (server && !firebaseProjectId) errors.push('Set FIREBASE_PROJECT_ID to the Firebase Authentication project ID.');
  if (server && env.FIREBASE_AUTH_EMULATOR_HOST) {
    errors.push('Unset FIREBASE_AUTH_EMULATOR_HOST. The HTTP server requires signed Firebase ID tokens.');
  }
  const allowedOrigins = server
    ? (env.CORS_ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean)
    : [];
  for (const origin of allowedOrigins) {
    try {
      const url = new URL(origin);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
        throw new Error();
      }
    } catch {
      errors.push('CORS_ALLOWED_ORIGINS must contain exact HTTP(S) origins without paths or wildcards.');
      break;
    }
  }

  if (env.PGSSL_CA_FILE && database.ssl) {
    try {
      database.ssl.ca = readFileSync(env.PGSSL_CA_FILE, 'utf8');
    } catch {
      errors.push('PGSSL_CA_FILE could not be read.');
    }
  }
  if (errors.length) throw new ConfigurationError(errors.join(' '));

  return { port, host: env.HOST || '127.0.0.1', allowedOrigins, database, firebaseProjectId };
}
