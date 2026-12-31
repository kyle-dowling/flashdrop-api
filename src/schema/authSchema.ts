import { z } from 'zod';

export const registerSchema = z.object( {
    email: z.email( 'Valid email is required' ),
    password: z.string().min( 8, 'Password must be at least 8 characters' ),
    role: z.enum( ['customer', 'admin'] ).optional().default( 'customer' ),
} );

export const loginSchema = z.object( {
    email: z.email(),
    password: z.string().min( 1, 'Password is required' ),
} );
