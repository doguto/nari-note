import { analyze, createSlots, parseRequest } from './service.mjs';

// 関数のタイムアウトより前に止め、最後の結果を書き終えてから返す
const TIMEOUT_MARGIN_MS = 3000;
const slots = createSlots();

// 結果は 1 行 1 JSON（NDJSON）で、深さがそろうたびに書き出す。失敗は {"error": ...} の行で伝える
export const handler = awslambda.streamifyResponse(async (event, responseStream, context) => {
  const controller = new AbortController();
  responseStream.on('close', () => controller.abort());
  responseStream.on('error', () => controller.abort());
  const write = (data) => responseStream.write(`${JSON.stringify(data)}\n`);
  try {
    if (event.action !== 'analyze') throw new Error(`未対応の action です: ${event.action}`);
    await analyze(slots, parseRequest(event), {
      deadline: Date.now() + context.getRemainingTimeInMillis() - TIMEOUT_MARGIN_MS,
      signal: controller.signal,
      onUpdate: write,
    });
  } catch (error) {
    console.error(error);
    write({ error: error.message });
  }
  await new Promise((resolve) => responseStream.end(resolve));
});
