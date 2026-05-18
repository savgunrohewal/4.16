import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import eventsRouter from './routes/events.js';
import sessionsRouter from './routes/sessions.js';
import featuresRouter from './routes/features.js';
import analyticsRouter from './routes/analytics.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.json({
    service: 'TrackFlow API',
    status: 'ok',
    architecture: ['range partitioned events table', '90-day archive strategy', 'read replica routing']
  });
});

app.use('/events', eventsRouter);
app.use('/sessions', sessionsRouter);
app.use('/features', featuresRouter);
app.use('/analytics', analyticsRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(port, () => {
  console.log(`TrackFlow API running on port ${port}`);
});
