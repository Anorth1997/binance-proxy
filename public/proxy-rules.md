# Binance Proxy Service — Rules & Usage

**Base URL:** `https://binance-proxy-0o01.onrender.com`

---

## How It Works

This service is a transparent HTTP proxy for the Binance REST API. It forwards any request to the appropriate Binance backend, optionally computing the HMAC-SHA256 signature required for private/signed endpoints.

The caller never needs to add `timestamp` or `signature` — the proxy handles both automatically when credentials are provided.

---

## Routing Rules

The proxy routes requests to different Binance backends based on the **path prefix**:

| Path prefix | Forwarded to | Product |
|---|---|---|
| `/fapi/*` | `https://fapi.binance.com` | USD-M Futures |
| `/dapi/*` | `https://dapi.binance.com` | COIN-M Futures |
| anything else | `https://api.binance.com` | Spot / Margin |

The path is forwarded **unchanged**. For example:
- `GET /api/v3/ticker/price` → `https://api.binance.com/api/v3/ticker/price`
- `GET /fapi/v1/ticker/price` → `https://fapi.binance.com/fapi/v1/ticker/price`
- `GET /dapi/v1/ticker/price` → `https://dapi.binance.com/dapi/v1/ticker/price`

---

## Authentication (Signed Endpoints)

For private/signed Binance endpoints, pass credentials as request headers:

| Header | Description |
|---|---|
| `X-MBX-APIKEY` | Your Binance API key |
| `X-MBX-SECRET` | Your Binance API secret |

When **both** headers are present, the proxy will:
1. Append `timestamp` (current epoch ms) to the query string
2. Compute `HMAC-SHA256(queryString + requestBody, secret)`
3. Append `signature` to the query string
4. Strip `X-MBX-SECRET` before forwarding (never sent to Binance)
5. Forward `X-MBX-APIKEY` to Binance as-is

**Do NOT add `timestamp` or `signature` yourself** — the proxy does this automatically.

---

## Endpoints

### Health Check
```
GET /health
```
Returns: `{ "status": "ok", "timestamp": <epoch_ms> }`

### Public Endpoints (no headers needed)
```
GET /api/v3/ticker/price?symbol=BTCUSDT
GET /fapi/v1/ticker/price?symbol=BTCUSDT
GET /dapi/v1/ticker/price?symbol=BTCUSD_PERP
GET /api/v3/exchangeInfo
GET /fapi/v1/exchangeInfo
```

### Private/Signed Endpoints (requires both headers)
```
GET /api/v3/account
GET /fapi/v2/account
GET /api/v3/openOrders
GET /fapi/v1/openOrders?symbol=BTCUSDT
POST /api/v3/order
POST /fapi/v1/order
```

---

## Example Calls

```bash
# Health check
curl https://binance-proxy-0o01.onrender.com/health

# Spot ticker (public)
curl "https://binance-proxy-0o01.onrender.com/api/v3/ticker/price?symbol=BTCUSDT"

# USD-M Futures ticker (public)
curl "https://binance-proxy-0o01.onrender.com/fapi/v1/ticker/price?symbol=BTCUSDT"

# Spot account info (signed)
curl -H "X-MBX-APIKEY: <your-api-key>" \
     -H "X-MBX-SECRET: <your-secret>" \
     "https://binance-proxy-0o01.onrender.com/api/v3/account"

# USD-M Futures account info (signed)
curl -H "X-MBX-APIKEY: <your-api-key>" \
     -H "X-MBX-SECRET: <your-secret>" \
     "https://binance-proxy-0o01.onrender.com/fapi/v2/account"

# Place a spot order (signed POST)
curl -X POST \
     -H "X-MBX-APIKEY: <your-api-key>" \
     -H "X-MBX-SECRET: <your-secret>" \
     -H "Content-Type: application/x-www-form-urlencoded" \
     --data "symbol=BTCUSDT&side=BUY&type=MARKET&quantity=0.001" \
     "https://binance-proxy-0o01.onrender.com/api/v3/order"
```

---

## Notes

- The proxy adds no authentication of its own — anyone with the URL can use it for public endpoints.
- Credentials (`X-MBX-SECRET`) are used transiently for signing and never logged or stored.
- Binance's original response status code, headers, and body are returned unchanged.
- Query parameters and request body are forwarded as-is (plus the auto-added `timestamp` and `signature` when signing).
