// やねうら王の WASM を CDN から読み込み、USI のコマンドと出力の行をメインスレッドと postMessage でやり取りする。
// emscripten の出力は importScripts で読む古典的なスクリプトなので、バンドルせずクラシック Worker として置く
let engine = null;

self.onmessage = async (event) => {
  const message = event.data;
  if (message.type === 'command') {
    engine?.postMessage(message.command);
    return;
  }
  if (message.type === 'load') {
    try {
      engine = await load(message.baseUrl, message.evalDir);
      engine.addMessageListener((line) => self.postMessage({ type: 'line', line }));
      self.postMessage({ type: 'loaded' });
    } catch (error) {
      self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }
};

async function fetchOk(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
  return response;
}

async function load(baseUrl, evalDir) {
  const [script, worker, wasm, nn, progress] = await Promise.all([
    fetchOk(`${baseUrl}/yaneuraou.js`).then((r) => r.blob()),
    fetchOk(`${baseUrl}/yaneuraou.worker.js`).then((r) => r.blob()),
    fetchOk(`${baseUrl}/yaneuraou.wasm`).then((r) => r.arrayBuffer()),
    fetchOk(`${baseUrl}/nn.bin`).then((r) => r.arrayBuffer()),
    fetchOk(`${baseUrl}/progress.bin`).then((r) => r.arrayBuffer()),
  ]);
  // 探索スレッドの Worker は別オリジンの URL からは作れないので、同一オリジン扱いの Blob URL から作らせる
  const scriptUrl = URL.createObjectURL(script);
  const workerUrl = URL.createObjectURL(worker);
  importScripts(scriptUrl);
  const yaneuraou = await self.YaneuraOu({
    wasmBinary: wasm,
    mainScriptUrlOrBlob: scriptUrl,
    locateFile: (path) => (path.endsWith('.worker.js') ? workerUrl : `${baseUrl}/${path}`),
  });
  yaneuraou.FS.mkdir(evalDir);
  yaneuraou.FS.writeFile(`${evalDir}/nn.bin`, new Uint8Array(nn));
  yaneuraou.FS.writeFile(`${evalDir}/progress.bin`, new Uint8Array(progress));
  return yaneuraou;
}
