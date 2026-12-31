import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import app from '../app.js';
import { db } from '../db/index.js';
import { products } from '../db/schema.js';
import { redis } from '../lib/redis.js';
import { receiptQueue, receiptWorker } from '../queues/receiptQueue.js';

describe( 'FlashDrop API Integration Tests', () => {
    // Spy on BullMQ so we verify jobs are queued without sending real emails
    const queueSpy = vi.spyOn( receiptQueue, 'add' ).mockResolvedValue( {} as any );

    beforeEach( async () => {
        queueSpy.mockClear();
        // Reset Postgres tables & Redis state before every test for 100% isolation
        await db.execute( sql`TRUNCATE TABLE orders, products, users RESTART IDENTITY CASCADE` );
        await redis.flushDb();
    } );

    afterAll( async () => {
        // Close open connections so Vitest exits cleanly without hanging
        await receiptWorker.close();
        await redis.quit();
    } );

    it( 'rejects invalid order payloads with 400 Zod validation error', async () => {
        const res = await request( app )
            .post( '/orders' )
            .send( { productId: 1, customerEmail: 'not-an-email', quantity: -3 } );

        expect( res.status ).toBe( 400 );
        expect( res.body.error ).toBe( 'Validation error' );
        expect( queueSpy ).not.toHaveBeenCalled();
    } );

    it( 'creates an order atomically, deducts stock, and queues a receipt job', async () => {
        const [product] = await db
            .insert( products )
            .values( { name: 'Test Keyboard', stock: 5, priceCents: 10000 } )
            .returning();

        const res = await request( app )
            .post( '/orders' )
            .send( {
                productId: product!.id,
                customerEmail: 'buyer@example.com',
                quantity: 2
            } );

        expect( res.status ).toBe( 201 );
        expect( res.body.quantity ).toBe( 2 );
        expect( queueSpy ).toHaveBeenCalledTimes( 1 );

        // Verify stock was deducted from 5 -> 3 in Postgres
        const [updated] = await db.select().from( products );
        expect( updated?.stock ).toBe( 3 );
    } );

    it( 'rolls back order creation when requested quantity exceeds stock', async () => {
        const [product] = await db
            .insert( products )
            .values( { name: 'Rare Mouse', stock: 1, priceCents: 8000 } )
            .returning();

        const res = await request( app )
            .post( '/orders' )
            .send( {
                productId: product!.id,
                customerEmail: 'buyer@example.com',
                quantity: 3,
            } );

        expect( res.status ).toBe( 400 );
        expect( res.body.error ).toBe( 'Product not found or insufficient stock' );
        expect( queueSpy ).not.toHaveBeenCalled();
    } );

    it( 'enforces RBAC on GET /orders/export (401 unauthenticated -> 403 customer -> 200 admin)', async () => {
        // 1. No token -> 401
        const unauthRes = await request( app ).get( '/orders/export' );
        expect( unauthRes.status ).toBe( 401 );

        // 2. Customer token -> 403
        await request( app )
            .post( '/auth/register' )
            .send( { email: 'cust@example.com', password: 'password123', role: 'customer' } );
        const custLogin = await request( app )
            .post( '/auth/login' )
            .send( { email: 'cust@example.com', password: 'password123' } );

        const forbiddenRes = await request( app )
            .get( '/orders/export' )
            .set( 'Authorization', `Bearer ${custLogin.body.token}` );
        expect( forbiddenRes.status ).toBe( 403 );

        // 3. Admin token -> 200
        await request( app )
            .post( '/auth/register' )
            .send( { email: 'admin@example.com', password: 'password123', role: 'admin' } );
        const adminLogin = await request( app )
            .post( '/auth/login' )
            .send( { email: 'admin@example.com', password: 'password123' } );

        const okRes = await request( app )
            .get( '/orders/export' )
            .set( 'Authorization', `Bearer ${adminLogin.body.token}` );
        expect( okRes.status ).toBe( 200 );
        expect( okRes.text ).toContain( 'id,productId,customerEmail,quantity,createdAt' );
    } );
} );
