import { pgTable, serial, text, integer, timestamp, index } from 'drizzle-orm/pg-core';

export const users = pgTable( 'users', {
    id: serial( 'id' ).primaryKey(),
    email: text( 'email' ).notNull().unique(),
    passwordHash: text( 'password_hash' ).notNull(),
    role: text( 'role' ).notNull().default( 'customer' ), // 'custom' | 'admin'
    createdAt: timestamp( 'created_at' ).defaultNow().notNull(),
} );

export const products = pgTable( 'products', {
    id: serial( 'id' ).primaryKey(),
    name: text( 'name' ).notNull(),
    stock: integer( 'stock' ).notNull(),
    priceCents: integer( 'price_cents' ).notNull(),
} );

export const orders = pgTable( 'orders', {
    id: serial( 'id' ).primaryKey(),
    productId: integer( 'product_id' )
        .notNull()
        .references( () => products.id ),
    customerEmail: text( 'customer_email' ).notNull(),
    quantity: integer( 'quantity' ).notNull(),
    createdAt: timestamp( 'created_at' ).defaultNow().notNull(),
},
    ( table ) => [index( 'orders_created_at_idx' ).on( table.createdAt )]
);