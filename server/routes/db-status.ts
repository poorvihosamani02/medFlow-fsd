import { Router } from 'express';
import { getMongoStatus, connectMongoDB, syncAllSQLiteToMongo, isMongoConnected } from '../mongodb.ts';

export const dbStatusRouter = Router();

dbStatusRouter.get('/status', async (req, res) => {
  const status = await getMongoStatus();
  return res.json(status);
});

dbStatusRouter.post('/reconnect', async (req, res) => {
  const { uri } = req.body;
  const success = await connectMongoDB(uri);
  const status = await getMongoStatus();
  return res.json({
    success,
    status,
  });
});

dbStatusRouter.post('/sync-now', async (req, res) => {
  if (!isMongoConnected()) {
    return res.status(400).json({ error: 'Cannot sync: MongoDB is not connected.' });
  }
  await syncAllSQLiteToMongo();
  const status = await getMongoStatus();
  return res.json({
    message: 'All local records successfully synchronized to MongoDB Atlas.',
    status,
  });
});
