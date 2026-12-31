import pino from 'pino';

export const logger = pino( {
    level: process.env.LOG_LEVEL ?? 'info',
    // Automatically scrub sensitive headers/fields before writing logs
    redact: {
        paths: ['req.headers.authorization', 'req.body.password'],
        censor: '[REDACTED]',
    },
    // Use human-readable formatting in dev, raw fast JSON in production
    ...( process.env.NODE_ENV !== 'production' && {
        transport: {
            target: 'pino-pretty',
            options: { colorize: true },
        },
    } ),
} );
