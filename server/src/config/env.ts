import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const cleanEnvString = (val: unknown) => {
  if (typeof val !== 'string') return val;
  return val.trim().replace(/^['"]+|['"]+$/g, '');
};

const optionalCleanString = z.preprocess(cleanEnvString, z.string().optional().or(z.literal('')));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.preprocess(cleanEnvString, z.string().default('http://localhost:5173')),
  RENDER_EXTERNAL_URL: optionalCleanString,
  DATABASE_URL: z.preprocess(
    cleanEnvString,
    z
      .string()
      .default(
        'postgresql://postgres:postgres@127.0.0.1:5432/postgres?schema=public&pgbouncer=true&connection_limit=1',
      ),
  ),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev_access_secret_change_me_in_production_32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev_refresh_secret_change_me_in_production_32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  SUPABASE_URL: z.preprocess(cleanEnvString, z.string().url().optional().or(z.literal(''))),
  SUPABASE_SERVICE_ROLE_KEY: optionalCleanString,
  SUPABASE_STORAGE_BUCKET: z.preprocess(cleanEnvString, z.string().default('Savora')),
});

export const env = envSchema.parse(process.env);

export function getAllowedOrigins(): string[] {
  return Array.from(
    new Set(
      [env.CLIENT_URL, env.RENDER_EXTERNAL_URL]
        .filter((u): u is string => Boolean(u && u.trim()))
        .map((u) => u.replace(/\/$/, '')),
    ),
  );
}
