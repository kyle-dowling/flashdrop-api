import 'dotenv/config';
import { createClient } from 'redis';
import { Redis } from 'ioredis';

if ( !process.env.REDIS_URL ) {
    throw new Error( 'Missing REDIS_URL environment variable' );
}

export const redis = createClient( {
    url: process.env.REDIS_URL,
} );

redis.on( 'error', ( err ) => console.error( 'Redis Client Error:', err ) );

await redis.connect();

// Construct an explicit iosredis instance for BullMQ in ESM Mode
export const bullConnection = new Redis(
    process.env.REDIS_URL ?? 'redis://localhost:6379',
    { maxRetriesPerRequest: null }
);
