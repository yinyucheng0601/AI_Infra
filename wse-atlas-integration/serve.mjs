import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 39883);
const host = '127.0.0.1';

const ENV_LLM = {
  baseUrl: (process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || '').trim(),
  apiKey: (process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '').trim(),
  model: (process.env.LLM_MODEL || process.env.OPENAI_MODEL || '').trim()
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function buildCompletionsUrl(baseUrl) {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/\/chat\/completions$/i.test(clean)) return clean;
  return `${clean}/chat/completions`;
}

async function handleApiChat(req, res) {
  try {
    const body = await readJsonBody(req);
    const ov = body.override || {};
    const baseUrl = String(ov.baseUrl || ENV_LLM.baseUrl || '').trim();
    const apiKey = String(ov.apiKey || (!ov.baseUrl ? ENV_LLM.apiKey : '') || '').trim();
    const model = String(ov.model || ENV_LLM.model || '').trim();

    if (!baseUrl || !model) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '未配置模型服务地址（Base URL）或模型名称（Model）。请在助手右上角「设置」或服务端环境变量中配置。' }));
      return;
    }

    const endpoint = buildCompletionsUrl(baseUrl);
    const payload = {
      model,
      messages: Array.isArray(body.messages) ? body.messages : [],
      temperature: typeof body.temperature === 'number' ? body.temperature : 0.2,
      stream: Boolean(body.stream)
    };
    if (Array.isArray(body.tools) && body.tools.length) {
      payload.tools = body.tools;
      if (body.tool_choice) payload.tool_choice = body.tool_choice;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => upstream.statusText);
      res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: `上游模型接口返回 ${upstream.status}: ${errText.slice(0, 600)}` }));
      return;
    }

    if (payload.stream && upstream.body) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive'
      });
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } finally {
        res.end();
      }
      return;
    }

    const jsonText = await upstream.text();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(jsonText);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `模型代理调用失败: ${err?.message || String(err)}` }));
  }
}

http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (req.method === 'GET' && urlPath === '/api/llm-config') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({
      serverConfigured: Boolean(ENV_LLM.baseUrl && ENV_LLM.model),
      model: ENV_LLM.model || '',
      hasBaseUrl: Boolean(ENV_LLM.baseUrl)
    }));
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/chat') {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '') ||
        (req.headers.origin && ![host,'localhost'].some(h=>req.headers.origin=== 'http://'+h+':'+port))) {
      res.writeHead(403); res.end(); return;
    }
    handleApiChat(req, res);
    return;
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve(root, rel);
  if (!full.startsWith(root)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(port, host, () => {
  console.log(`Design server listening at http://${host}:${port}/index.html`);
  if (ENV_LLM.baseUrl && ENV_LLM.model) {
    console.log(`LLM proxy ready via env: model=${ENV_LLM.model}`);
  }
});
