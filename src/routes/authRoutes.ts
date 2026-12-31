import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { redis } from '../lib/redis.js';
import { registerSchema, loginSchema } from '../schema/authSchema.js';
import { AppError } from '../utils/appError.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-fallback-secret';

const authLimiter = rateLimit( {
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: 'fail', error: 'Too many auth attempts, please try again in a minute' },
    store: new RedisStore( {
        sendCommand: ( ...args: string[] ) => redis.sendCommand( args ),
    } ),
} );

router.use( authLimiter );

router.post( '/register', async ( req, res, next ) => {
    try {
        const { email, password, role } = registerSchema.parse( req.body );
        const passwordHash = await bcrypt.hash( password, 10 );

        const [newUser] = await db
            .insert( users )
            .values( { email, passwordHash, role } )
            .returning( { id: users.id, email: users.email, role: users.role } );

        res.status( 201 ).json( newUser );
    } catch ( err ) {
        next( err );
    }
} );

router.post( '/login', async ( req, res, next ) => {
    try {
        const { email, password } = loginSchema.parse( req.body );

        const [user] = await db.select().from( users ).where( eq( users.email, email ) );
        if ( !user ) {
            throw new AppError( 'Invalid email or password', 401 );
        }

        const isMatch = await bcrypt.compare( password, user.passwordHash );
        if ( !isMatch ) {
            throw new AppError( 'Invalid email or password', 401 );
        }

        const token = jwt.sign( { userId: user.id, role: user.role }, JWT_SECRET, {
            expiresIn: '15m',
        } );

        res.json( { token } );
    } catch ( err ) {
        next( err );
    }
} );

export default router;
