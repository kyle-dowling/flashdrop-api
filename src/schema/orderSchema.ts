import { z } from 'zod';

export const createOrderSchema = z.object( {
    productId: z.number().int().positive(),
    customerEmail: z.email( 'Please provide a valid email address' ),
    quantity: z.number().int().min( 1, 'Quantity must be at least 1' ).max( 10, 'Max 10 per order' ),
} );

export const getOrdersQuerySchema = z.object( {
    limit: z.coerce.number().int().min( 1 ).max( 50 ).default( 5 ),
    cursor: z.coerce.number().int().positive().optional(),
} );

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
