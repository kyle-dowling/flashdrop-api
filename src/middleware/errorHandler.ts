import { type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/appError.js';
import { logger } from '../lib/logger.js';

export const errorHandler: ErrorRequestHandler = ( err, req, res, _next ) => {
    if ( err instanceof z.ZodError ) {
        const details = err.issues.map( ( issue ) => ( {
            field: issue.path.join( '.' ),
            message: issue.message,
        } ) );

        res.status( 400 ).json( {
            status: 'fail',
            error: 'Validation error',
            details,
        } );
        return;
    }

    let error = err;
    const pgError = err.cause ?? err;

    if ( pgError.code === '22P02' ) {
        error = new AppError( 'Invalid ID format', 400 );
    } else if ( pgError.code === '23502' ) {
        error = new AppError( `Missing required field: ${pgError.column}`, 400 );
    } else if ( pgError.code === '23505' ) {
        error = new AppError( 'Duplicate value violates unique constraint', 400 );
    }

    const statusCode = error.statusCode || 500;
    const message = error.isOperational ? error.message : 'Internal Server Error';

    if ( !error.isOperational ) {
        logger.error( { err, reqId: req.id }, 'Unexpected server error' );
    }

    res.status( statusCode ).json( {
        status: statusCode >= 500 ? 'error' : 'fail',
        error: message,
    } );
};
