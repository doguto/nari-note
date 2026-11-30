import { forbiddenHandler } from '@/lib/forbiddenHandler';
import { unauthorizedHandler } from '@/lib/unauthorizedHandler';

interface ServerSentEventsOptions<T> {
  signal: AbortSignal;
  onData: (data: T) => void;
}

// 生成された API クライアントはストリームを扱えないので、fetch で POST し、data イベントを届いた順に渡す。
// error イベントが来るか、done イベントの前に閉じられたら（経路の途中で切れた等）失敗にする
export async function postServerSentEvents<T>(url: string, body: unknown, { signal, onData }: ServerSentEventsOptions<T>): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => undefined)) as { message?: string; code?: string } | undefined;
    if (response.status === 401) unauthorizedHandler.trigger();
    else if (response.status === 403) forbiddenHandler.trigger(error?.message, error?.code);
    throw new Error(error?.message ?? `Request failed with status ${response.status}`);
  }
  if (!response.body) throw new Error('Response body is empty');

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error('Server-sent events stream closed before done event');
    buffer += value;
    let end: number;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const event = parseEvent(block);
      if (event.type === 'error') throw new Error('Server-sent events stream failed');
      if (event.type === 'done') {
        await reader.cancel();
        return;
      }
      if (event.type === 'message' && event.data) onData(JSON.parse(event.data) as T);
    }
  }
}

function parseEvent(block: string): { type: string; data: string } {
  let type = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    const index = line.indexOf(':');
    // コロンで始まる行はコメント
    if (index === 0) continue;
    const field = index < 0 ? line : line.slice(0, index);
    const value = index < 0 ? '' : line.slice(index + 1).replace(/^ /, '');
    if (field === 'event') type = value;
    else if (field === 'data') data.push(value);
  }
  return { type, data: data.join('\n') };
}
