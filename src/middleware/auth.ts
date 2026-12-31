import { type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/appError.js';

const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-fallback-secret';

interface JwtPayload {
    userId: number;
    role: string;
}

// 1. Authentication Middleware: Verifies the JWT and attaches req.user
export const requireAuth: RequestHandler = ( req, _res, next ) => {
    const authHeader = req.header( 'Authorization' );

    if ( !authHeader || !authHeader.startsWith( 'Bearer ' ) ) {
        return next( new AppError( 'Missing or invalid Authorization header', 401 ) );
    }

    const token = authHeader.slice( 7 );

    try {
        const payload = jwt.verify( token, JWT_SECRET ) as JwtPayload;
        req.user = { userId: payload.userId, role: payload.role };
        next();
    } catch ( err ) {
        next( new AppError( 'Invalid or expired token', 401 ) );
    }
};

// 2. Authorization Middleware Factory: Checks req.user.role
export const requireRole = ( allowedRole: string ): RequestHandler => {
    return ( req, _res, next ) => {
        if ( !req.user ) {
            return next( new AppError( 'Authentication required', 401 ) );
        }

        if ( req.user.role !== allowedRole ) {
            return next( new AppError( 'Forbidden: insufficient permissions', 403 ) );
        }

        next();
    };
};
