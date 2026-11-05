import 'express-async-errors';
import express, { json } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler } from './middleware/error.js';
import { requestLog } from './middleware/request-log.js';
import { healthRouter } from './routes/health.js';
import { devicesRouter } from './routes/devices.js';
import { recordingsRouter } from './routes/recordings.js';
import { shareRouter } from './routes/share.js';
import { orgsRouter } from './routes/orgs.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(requestLog());

  app.use(
    json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.use('/health', healthRouter);
  app.use('/v1/devices', devicesRouter);
  app.use('/v1/recordings', recordingsRouter);
  app.use('/v1/share', shareRouter);
  app.use('/v1/orgs', orgsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(errorHandler);

  return app;
}
