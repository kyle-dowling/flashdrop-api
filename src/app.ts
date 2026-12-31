import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import crypto from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { products } from './db/schema.js';
import { redis } from './lib/redis.js';
import { logger } from './lib/logger.js';
import authRoutes from './routes/authRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use( helmet() );
app.use(
    cors( {
        origin: process.env.ALLOWED_ORIGIN ?? 'http://localhost:5173',
    } )
);
app.use( express.json() );
app.use(
    pinoHttp( {
        logger,
        genReqId: ( req ) => req.header( 'x-request-id' ) ?? crypto.randomUUID(),
    } )
);

app.get( '/health', async ( _req, res ) => {
    try {
        await db.execute( sql`SELECT 1` );
        await redis.ping();
        res.status( 200 ).json( { status: 'ok', postgres: 'up', redis: 'up' } );
    } catch ( err ) {
        logger.error( { err }, 'Health check failed' );
        res.status( 503 ).json( { status: 'error', message: 'Service unavailable' } );
    }
} );

app.post( '/seed', async ( _req, res, next ) => {
    try {
        const [product] = await db
            .insert( products )
            .values( { name: 'Limited Edition Mechanical Keyboard', stock: 10, priceCents: 15000 } )
            .returning();
        res.status( 201 ).json( product );
    } catch ( err ) {
        next( err );
    }
} );

app.use( '/auth', authRoutes );
app.use( '/orders', orderRoutes );

app.use( errorHandler );

export default app;
