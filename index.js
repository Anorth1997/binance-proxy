const express = require('express');
const axios = require('axios');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const BINANCE_BASES = {
  fapi: 'https://fapi.binance.com',
  dapi: 'https://dapi.binance.com',
};
const BINANCE_DEFAULT = 'https://api.binance.com';

// Hop-by-hop headers to strip before forwarding
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailers', 'transfer-encoding', 'upgrade',
  'host', 'x-mbx-secret',
]);

// Serve static docs (e.g. /proxy-rules.md) before the catch-all proxy handler
app.use(express.static('public'));

// Capture raw body as Buffer for accurate signing
app.use(express.raw({ type: '*/*', limit: '10mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.all('*', async (req, res) => {
  const apiKey = req.headers['x-mbx-apikey'];
  const secret = req.headers['x-mbx-secret'];

  // Build query params
  const params = new URLSearchParams(req.query);

  if (apiKey && secret) {
    params.set('timestamp', Date.now().toString());
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString() : '';
    const payload = params.toString() + rawBody;
    const signature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
    params.set('signature', signature);
  }

  // Build outgoing headers (strip hop-by-hop + secret)
  const outHeaders = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!HOP_BY_HOP.has(key.toLowerCase())) {
      outHeaders[key] = value;
    }
  }

  const prefix = req.path.split('/')[1]; // e.g. 'fapi', 'dapi', 'api'
  const base = BINANCE_BASES[prefix] || BINANCE_DEFAULT;
  const targetUrl = `${base}${req.path}`;

  try {
    const response = await axios.request({
      method: req.method,
      url: targetUrl,
      params: Object.fromEntries(params),
      headers: outHeaders,
      data: Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined,
      validateStatus: () => true,
      responseType: 'arraybuffer',
    });

    // Forward Binance's response headers (skip hop-by-hop)
    for (const [key, value] of Object.entries(response.headers)) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    }

    res.status(response.status).send(Buffer.from(response.data));
  } catch (err) {
    res.status(502).json({ error: 'Proxy error', message: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Binance proxy listening on port ${PORT}`);
});
