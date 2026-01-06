import { Router, Request, Response } from 'express';
import { pool } from './db';
import { Worker } from 'worker_threads';
import path from 'path';

const router = Router();

// Function to run heavy encryption in a worker thread
const runHeavyEncryption = () => {
    return new Promise<void>((resolve, reject) => {
        const worker = new Worker(path.join(__dirname, 'utils/cryptoWorker.js'));
        worker.on('message', () => {
            resolve();
        });
        worker.on('error', reject);
        worker.postMessage({});
    });
};

// --- INVENTORY MANAGEMENT ---

// GET /hospital-status
// Returns the current inventory count.
router.get('/hospital-status', async (req: Request, res: Response) => {
    try {
        const result = await pool.query('SELECT count FROM inventory WHERE item_name = $1', ['Pfizer-Batch-A']);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Inventory not found' });
        }
        res.json({ count: result.rows[0].count });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// POST /reserve-dose
// Accepts a patientId. Checks if stock > 0. Decrements stock. Inserts a reservation.
router.post('/reserve-dose', async (req: Request, res: Response) => {
    const { patientId } = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Attempt to decrement stock only if count > 0 (optimistic locking)
        const updateRes = await client.query('UPDATE inventory SET count = count - 1 WHERE item_name = $1 AND count > 0', ['Pfizer-Batch-A']);

        if (updateRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'No doses available' });
        }

        // Create reservation
        await client.query('INSERT INTO reservations (patient_id, status, timestamp) VALUES ($1, $2, NOW())', [patientId, 'CONFIRMED']);

        await client.query('COMMIT');
        res.json({ success: true, message: 'Dose reserved' });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        client.release();
    }
});

// --- VITALS INGESTION ---

// POST /ingest-vitals
// Accepts raw vitals. Performs heavy encryption. Returns success.
router.post('/ingest-vitals', async (req: Request, res: Response) => {
    const { vitals } = req.body;

    // Perform heavy encryption in a worker thread (CPU bound)
    await runHeavyEncryption();

    // In a real app, we would save the encrypted vitals to DB here

    res.json({ success: true, message: 'Vitals processed' });
});

export default router;
