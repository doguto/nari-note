import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { analyze, createSlots, parseRequest, RequestError } from './service.mjs';

const slots = createSlots();

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}');
  } catch {
    throw new RequestError('JSON の形式が正しくありません');
  }
}

// Lambda と同じく、結果を NDJSON で深さがそろうたびに書き出す
async function handleAnalyze(req, res) {
  let request;
  try {
    request = parseRequest(await readJson(req));
  } catch (error) {
    if (error instanceof RequestError) return sendJson(res, 400, { error: error.message });
    throw error;
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
  const write = (data) => res.write(`${JSON.stringify(data)}\n`);
  try {
    await analyze(slots, request, { signal: controller.signal, onUpdate: write });
  } catch (error) {
    console.error(error);
    write({ error: error.message });
  }
  res.end();
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  res.on('finish', () => console.info(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`));
  try {
    if (req.method === 'GET' && req.url === '/health') return sendJson(res, 200, { status: 'ok' });
    if (req.method === 'POST' && req.url === '/analyze') return await handleAnalyze(req, res);
    sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, 500, { error: error.message });
    else res.end();
  }
});

const { values } = parseArgs({
  options: {
    host: { type: 'string', default: process.env.HOST ?? '127.0.0.1' },
    port: { type: 'string', default: process.env.PORT ?? '8790' },
  },
});
server.listen(Number(values.port), values.host, () => {
  console.info(`nari-note-engine listening on ${values.host}:${values.port}`);
});
