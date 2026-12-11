/**
 * @file Darts-sovelluksen MCP-palvelin ilman ulkoisia riippuvuuksia. Agentti puhuu palvelimelle stdio-yhteydellä
 * (JSON-RPC, viesti per rivi), ja palvelin välittää työkalukutsut avoimelle sovellukselle (SSE + POST, vain tämä kone).
 *
 * @ai AI-GENERATED (Claude)
 */

import { createServer } from 'node:http';
import { createInterface } from 'node:readline';

const PORT = 3917;
const TOOLS = [
  {
    name: 'record_throw',
    description:
      'Record the total of a three-dart visit for the player whose turn it is. Busts and impossible totals are rejected. ' +
      'A checkout (score equal to the remaining score) also needs checkout_darts.',
    inputSchema: {
      type: 'object',
      properties: {
        player: { type: 'string', description: 'Name of the player who threw (checked against the current turn).' },
        score: { type: 'integer', minimum: 0, maximum: 180 },
        checkout_darts: { type: 'integer', minimum: 1, maximum: 3, description: 'Darts used for a checkout.' }
      },
      required: ['score']
    }
  },
  {
    name: 'get_checkout_suggestion',
    description: 'Suggest the checkout route for a remaining score (defaults to the current player).',
    inputSchema: { type: 'object', properties: { remaining_score: { type: 'integer', minimum: 1 } } }
  },
  {
    name: 'undo_last_throw',
    description: 'Undo the previous entry, for example when speech recognition misheard.',
    inputSchema: { type: 'object', properties: {} }
  }
];

let browser = null;
let bridgeError = null;
let nextId = 1;
const pending = new Map();

/**
 * Sallitaan vain tällä koneella ajettava sovellus: muut sivustot eivät saa ohjata peliä.
 * AI-GENERATED (Claude)
 */
const allowedOrigin = (origin) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin ?? '');

const bridge = createServer((req, res) => {
  const { origin, host } = req.headers;
  if (!allowedOrigin(origin) || host !== `127.0.0.1:${PORT}`) {
    res.writeHead(403).end();
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Headers': 'Content-Type' }).end();
  } else if (req.method === 'GET' && req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(': connected\n\n');
    browser?.end();
    browser = res;
    req.on('close', () => {
      if (browser === res) browser = null;
    });
  } else if (req.method === 'POST' && req.url === '/result') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10_000) req.destroy();
    });
    req.on('end', () => {
      try {
        const { id, text, isError } = JSON.parse(body);
        pending.get(id)?.({ text: String(text), isError: isError === true });
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end();
      }
    });
  } else {
    res.writeHead(404).end();
  }
});
// Varattu portti (esim. toinen agentti-istunto) ei kaada palvelinta, mutta työkalukutsut kertovat syyn.
bridge.on('error', (error) => {
  bridgeError =
    error.code === 'EADDRINUSE'
      ? `Port ${PORT} is already used by another darts MCP server (another agent session?). Close it and restart this one.`
      : `Bridge error: ${error.message}`;
  console.error(bridgeError);
});
bridge.listen(PORT, '127.0.0.1');

/**
 * Lähettää työkalukutsun sovellukselle ja odottaa vastausta.
 * AI-GENERATED (Claude)
 */
function callApp(tool, args) {
  return new Promise((resolve, reject) => {
    if (bridgeError) {
      reject(new Error(bridgeError));
      return;
    }
    if (!browser) {
      reject(new Error('The app is not connected. Open a local x01 game and press the AI agent (MCP) button.'));
      return;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('The app did not answer in time.'));
    }, 5000);
    pending.set(id, (reply) => {
      clearTimeout(timer);
      pending.delete(id);
      resolve(reply);
    });
    browser.write(`data: ${JSON.stringify({ id, tool, args })}\n\n`);
  });
}

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

/**
 * Käsittelee yhden MCP-viestin.
 * AI-GENERATED (Claude)
 */
async function handle(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    send({ id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    send({ id: null, error: { code: -32600, message: 'Invalid Request' } });
    return;
  }
  const { id, method, params } = message;
  if (id === undefined) return; // ilmoitus, ei vastata
  if (method === 'initialize') {
    send({
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'darts-pro', version: '1.0.0' }
      }
    });
  } else if (method === 'ping') {
    send({ id, result: {} });
  } else if (method === 'tools/list') {
    send({ id, result: { tools: TOOLS } });
  } else if (method === 'tools/call') {
    if (!TOOLS.some((tool) => tool.name === params?.name)) {
      send({ id, error: { code: -32602, message: 'Unknown tool' } });
      return;
    }
    try {
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      const { text, isError } = await callApp(params.name, args);
      send({ id, result: { content: [{ type: 'text', text }], isError } });
    } catch (error) {
      send({ id, result: { content: [{ type: 'text', text: error.message }], isError: true } });
    }
  } else {
    send({ id, error: { code: -32601, message: 'Method not found' } });
  }
}

createInterface({ input: process.stdin })
  .on('line', (line) =>
    handle(line).catch((error) => send({ id: null, error: { code: -32603, message: `Internal error: ${error.message}` } }))
  ).on('close', () => process.exit(0));
