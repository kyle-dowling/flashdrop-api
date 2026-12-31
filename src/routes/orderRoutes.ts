import { Router } from 'express';
import { sql, lt, desc } from 'drizzle-orm';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { db } from '../db/index.js';
import { products, orders } from '../db/schema.js';
import { redis } from '../lib/redis.js';
import { logger } from '../lib/logger.js';
import { receiptQueue } from '../queues/receiptQueue.js';
import { createOrderSchema } from '../schema/orderSchema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/appError.js';

const router = Router();

// POST /orders
router.post( '/', async ( req, res, next ) => {
    try {
        const { productId, customerEmail, quantity } = createOrderSchema.parse( req.body );
        const idempotencyKey = req.header( 'Idempotency-Key' );

        if ( idempotencyKey ) {
            const savedResponse = await redis.get( `idempotency:${idempotencyKey}` );
            if ( savedResponse ) {
                logger.info( { idempotencyKey }, 'Idempotent replay returned' );
                return res.status( 200 ).json( JSON.parse( savedResponse ) );
            }
        }

        const result = await db.transaction( async ( tx ) => {
            const [updatedProduct] = await tx
                .update( products )
                .set( { stock: sql`${products.stock} - ${quantity}` } )
                .where( sql`${products.id} = ${productId} AND ${products.stock} >= ${quantity}` )
                .returning();

            if ( !updatedProduct ) {
                throw new AppError( 'Product not found or insufficient stock', 400 );
            }

            const [newOrder] = await tx
                .insert( orders )
                .values( { productId, customerEmail, quantity } )
                .returning();

            if ( !newOrder ) {
                throw new AppError( 'Failed to create order', 500 );
            }

            return { newOrder, productName: updatedProduct.name };
        } );

        // Invalidate product + cached order pages
        await redis.del( `product:${productId}` );
        const orderCacheKeys = await redis.keys( 'orders:*' );
        if ( orderCacheKeys.length > 0 ) {
            await redis.del( orderCacheKeys );
        }

        await receiptQueue.add(
            'send-receipt',
            {
                orderId: result.newOrder.id,
                customerEmail,
                productName: result.productName,
                quantity,
            },
            {
                attempts: 3,
                backoff: { type: 'exponential', delay: 1000 },
            }
        );

        if ( idempotencyKey ) {
            await redis.set( `idempotency:${idempotencyKey}`, JSON.stringify( result.newOrder ), {
                EX: 86400,
            } );
        }

        res.status( 201 ).json( result.newOrder );
    } catch ( err ) {
        next( err );
    }
} );

// GET /orders (Cursor Pagination + Cache-Aside)
router.get( '/', async ( req, res, next ) => {
    try {
        const limit = Math.min( Number( req.query.limit ) || 5, 50 );
        const cursor = req.query.cursor ? Number( req.query.cursor ) : null;
        const cacheKey = cursor ? `orders:cursor:${cursor}:limit:${limit}` : `orders:first-page:limit:${limit}`;

        const cached = await redis.get( cacheKey );
        if ( cached ) {
            logger.info( { cacheKey }, 'Cache hit' );
            return res.json( JSON.parse( cached ) );
        }

        logger.info( { cacheKey }, 'Cache miss, querying Postgres' );

        const rows = await db
            .select()
            .from( orders )
            .where( cursor ? lt( orders.id, cursor ) : undefined )
            .orderBy( desc( orders.id ) )
            .limit( limit );

        const lastRow = rows[rows.length - 1];
        const nextCursor = rows.length === limit && lastRow ? lastRow.id : null;
        const responsePayload = { data: rows, nextCursor };

        await redis.set( cacheKey, JSON.stringify( responsePayload ), { EX: 30 } );
        res.json( responsePayload );
    } catch ( err ) {
        next( err );
    }
} );

// GET /orders/export (Admin-only CSV Stream)
router.get( '/export', requireAuth, requireRole( 'admin' ), async ( _req, res, next ) => {
    try {
        res.setHeader( 'Content-Type', 'text/csv' );
        res.setHeader( 'Content-Disposition', 'attachment; filename="orders.csv"' );

        async function* generateOrderCsv() {
            yield 'id,productId,customerEmail,quantity,createdAt\n';
            const allOrders = await db.select().from( orders ).orderBy( desc( orders.id ) );
            for ( const order of allOrders ) {
                yield `${order.id},${order.productId},${order.customerEmail},${order.quantity},${order.createdAt.toISOString()}\n`;
            }
        }

        await pipeline( Readable.from( generateOrderCsv() ), res );
    } catch ( err ) {
        next( err );
    }
} );

export default router;
