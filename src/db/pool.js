import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const primaryConnectionString = process.env.PRIMARY_DB_URL || process.env.DATABASE_URL;
const replicaConnectionString = process.env.REPLICA_DB_URL || primaryConnectionString;

if (!primaryConnectionString) {
  throw new Error('PRIMARY_DB_URL or DATABASE_URL must be set');
}

export const primaryPool = new Pool({ connectionString: primaryConnectionString });
export const replicaPool = new Pool({ connectionString: replicaConnectionString });

export async function queryWrite(text, params = []) {
  return primaryPool.query(text, params);
}

export async function queryRead(text, params = []) {
  return replicaPool.query(text, params);
}

export async function closePools() {
  await Promise.all([primaryPool.end(), replicaPool.end()]);
}
