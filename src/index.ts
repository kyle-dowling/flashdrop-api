import app from './app.js';
import { logger } from './lib/logger.js';
import { redis } from './lib/redis.js';
import { receiptWorker } from './queues/receiptQueue.js';

const PORT = Number( process.env.PORT ) || 3000;

const server = app.listen( PORT, () => {
    logger.info( `🚀 FlashDrop API running on http://localhost:${PORT}` );
} );

async function shutdown( signal: string ) {
    logger.info( { signal }, 'Received shutdown signal, closing gracefully...' );

    server.close( async () => {
        try {
            await receiptWorker.close();
            await redis.quit();
            logger.info( 'All connections closed cleanly. Exiting.' );
            process.exit( 0 );
        } catch ( err ) {
            logger.error( { err }, 'Error during graceful shutdown' );
            process.exit( 1 );
        }
    } );
}

process.on( 'SIGTERM', () => shutdown( 'SIGTERM' ) );
process.on( 'SIGINT', () => shutdown( 'SIGINT' ) );
