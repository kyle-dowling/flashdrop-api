import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../lib/redis.js';

export interface ReceiptJobData {
    orderId: number;
    customerEmail: string;
    productName: string;
    quantity: number;
}

// 1. Producer Queue
export const receiptQueue = new Queue<ReceiptJobData>( 'receipt-emails', {
    connection: bullConnection,
} );

// 2. Background Worker
export const receiptWorker = new Worker<ReceiptJobData>(
    'receipt-emails',
    async ( job ) => {
        console.log( `📧 [Worker] Sending receipt for Order #${job.data.orderId} to ${job.data.customerEmail}...` );

        // Simulate a slow 2-second third-party email service
        await new Promise( ( resolve ) => setTimeout( resolve, 2000 ) );
        console.log( `✅ [Worker] Receipt sent for Order #${job.data.orderId}!` );
    },
    { connection: bullConnection }
);
