import { Router, type Request } from 'express';
import { launchesService } from './launches.service.js';

function pagination(req: Request) {
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Math.floor(Number(req.query.limit)) || 10),
  );
  return { page, limit };
}

export const launchesRouter = Router();

launchesRouter.get('/next', async (_req, res) => {
  res.json(await launchesService.getNext());
});

launchesRouter.get('/latest', async (_req, res) => {
  res.json(await launchesService.getLatest());
});

launchesRouter.get('/upcoming', async (req, res) => {
  const { page, limit } = pagination(req);
  res.json(await launchesService.listUpcoming(page, limit));
});

launchesRouter.get('/past', async (req, res) => {
  const { page, limit } = pagination(req);
  res.json(await launchesService.listPast(page, limit));
});
