// 1944 exa kingdom main kod
import tls from 'tls';
import WebSocket from 'ws';
import extractJsonFromString from 'extract-json-from-string';
import axios from 'axios';
import http2 from 'http2';

const config = {
  token: '',
  serverId: '',
  channelId: '',
  password: "Exacan0042"
};

const state = {
  guilds: {},
  vanity: { vanity: "", event: null },
  mfaToken: null,
  savedTicket: null,
  lastSequence: null,
  heartbeatInterval: null,
  sessionCache: new Map(),
  tlsSocket: null,
  websocket: null,
  session: null
};

const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.1130 Chrome/128.0.6613.186 Electron/32.2.7 Safari/537.36',
  'Authorization': config.token,
  'Content-Type': 'application/json',
  'X-Super-Properties': 'eyJvcyI6IldpbmRvd3MiLCJicm93c2VyIjoiRGlzY29yZCBDbGllbnQiLCJyZWxlYXNlX2NoYW5uZWwiOiJwdGIiLCJjbGllbnRfdmVyc2lvbiI6IjEuMC4xMTMwIiwib3NfdmVyc2lvbiI6IjEwLjAuMTkwNDUiLCJvc19hcmNoIjoieDY0IiwiYXBwX2FyY2giOiJ4NjQiLCJzeXN0ZW1fbG9jYWxlIjoidHIiLCJoYXNfY2xpZW50X21vZHMiOmZhbHNlLCJicm93c2VyX3VzZXJfYWdlbnQiOiJNb3ppbGxhLzUuMCAoV2luZG93cyBOVCAxMC4wOyBXaW42NDsgeDY0KSBBcHBsZVdlYktpdC81MzcuMzYgKEtIVE1MLCBsaWtlIEdlY2tvKSBkaXNjb3JkLzEuMC4xMTMwIENocm9tZS8xMjguMC42NjEzLjE4NiBFbGVjdHJvbi8zMi4yLjcgU2FmYXJpLzUzNy4zNiIsImJyb3dzZXJfdmVyc2lvbiI6IjMyLjIuNyIsIm9zX3Nka192ZXJzaW9uIjoiMTkwNDUiLCJjbGllbnRfYnVpbGRfbnVtYmVyIjozNjY5NTUsIm5hdGl2ZV9idWlsZF9udW1iZXIiOjU4NDYzLCJjbGllbnRfZXZlbnRfc291cmNlIjpudWxsfQ=='
};

const createSession = () => {
  if (state.session) state.session.destroy();
  state.session = http2.connect("https://canary.discord.com", {
    settings: { enablePush: false },
    secureContext: tls.createSecureContext({ ciphers: 'ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES128-GCM-SHA256' })
  });
  state.session.on('error', () => setTimeout(createSession, 3000));
  state.session.on('close', () => setTimeout(createSession, 3000));
};

const request = async (method, path, customHeaders = {}, body = null) => {
  if (!state.session || state.session.destroyed) createSession();
  const requestHeaders = { ...headers, ...customHeaders, ":method": method, ":path": path, ":authority": "canary.discord.com", ":scheme": "https" };
  return new Promise((resolve, reject) => {
    const stream = state.session.request(requestHeaders);
    const chunks = [];
    stream.on("data", chunk => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks).toString()));
    stream.on("error", reject);
    body ? stream.end(body) : stream.end();
  });
};

const handleData = async (data) => {
  try {
    const ext = await extractJsonFromString(data.toString());
    const find = Array.isArray(ext) ? ext.find(e => e.code || (e.message && e.message.toLowerCase().includes("rate"))) : null;
    if (find) {
      console.log(find);
      state.vanity.vanity = find;
      const content = `**||@everyone|| ${state.vanity.vanity}\n\`\`\`json\n${JSON.stringify(find, null, 2)}\`\`\`**`;
      const reqBody = JSON.stringify({ content });
      const req = `POST /api/v7/channels/${config.channelId}/messages HTTP/1.1\r\nHost: canary.discord.com\r\nAuthorization: ${config.token}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(reqBody)}\r\n\r\n${reqBody}`;
      if (state.tlsSocket?.writable) state.tlsSocket.write(req);
    }
  } catch (e) {}
};

const refreshMfaToken = async () => {
  try {
    const initialResponse = await request("PATCH", `/api/v7/guilds/${config.serverId}/vanity-url`);
    const data = JSON.parse(initialResponse);
    if (data.code === 60003) {
      state.savedTicket = data.mfa.ticket;
      const mfaResponse = await request("POST", "/api/v9/mfa/finish", {}, JSON.stringify({ ticket: state.savedTicket, mfa_type: "password", data: config.password }));
      const mfaData = JSON.parse(mfaResponse);
      if (mfaData.token) {
        state.mfaToken = mfaData.token;
        console.log('MFA token yenilendi.');
      }
    }
  } catch (e) {}
};

const performRequests = (vanityCode) => {
  const requestBody = { code: vanityCode };
  state.vanity.vanity = vanityCode;
  const mfaHeaders = { "X-Discord-MFA-Authorization": state.mfaToken, Cookie: `__Secure-recent_mfa=${state.mfaToken}` };
  
  // TLS Request
  const tlsReq = () => {
    if (state.tlsSocket?.writable) {
      const jsonBody = JSON.stringify(requestBody);
      const req = `PATCH /api/v7/guilds/${config.serverId}/vanity-url HTTP/1.1\r\nHost: canary.discord.com\r\nAuthorization: ${config.token}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(jsonBody)}\r\nX-Discord-MFA-Authorization: ${state.mfaToken}\r\nCookie: __Secure-recent_mfa=${state.mfaToken}\r\n\r\n${jsonBody}`;
      state.tlsSocket.write(req, 'utf-8');
    }
  };

  // HTTP2 Request
  const http2Req = () => request("PATCH", `/api/v10/guilds/${config.serverId}/vanity-url`, mfaHeaders, JSON.stringify(requestBody)).catch(() => {});

  // Axios Request
  const axiosReq = () => axios.patch(`https://canary.discord.com/api/v9/guilds/${config.serverId}/vanity-url`, requestBody, {
    headers: { ...headers, ...mfaHeaders },
    maxRedirects: 0,
    validateStatus: () => true
  }).catch(() => {});

  // Execute all requests simultaneously
  Promise.race([tlsReq(), tlsReq(), http2Req(), http2Req(), axiosReq()]).catch(() => {});
};

const handleWebSocketMessage = (message) => {
  try {
    const { op, t, d, s } = JSON.parse(message.data);
    if (s) state.lastSequence = s;
    
    if (t === "GUILD_UPDATE") {
      const find = state.guilds[d.guild_id];
      if (find && find !== d.vanity_url_code) process.nextTick(() => performRequests(find));
    } else if (t === "READY") {
      d.guilds.forEach(({ id, vanity_url_code }) => {
        if (vanity_url_code) {
          state.guilds[id] = vanity_url_code;
          console.log(`Guild: ${vanity_url_code}`);
        }
      });
    }
    
    if (op === 7) reconnect();
    else if (op === 10) {
      clearInterval(state.heartbeatInterval);
      state.heartbeatInterval = setInterval(() => {
        if (state.websocket?.readyState === WebSocket.OPEN) {
          state.websocket.send(JSON.stringify({ op: 1, d: state.lastSequence }));
        }
      }, op.d?.heartbeat_interval || 41250);
    }
  } catch (e) {}
};

const connectWebSocket = () => {
  try {
    state.websocket = new WebSocket("wss://gateway-us-east1-b.discord.gg");
    state.websocket.onclose = reconnect;
    state.websocket.onmessage = handleWebSocketMessage;
    state.websocket.onerror = reconnect;
    state.websocket.onopen = () => {
      state.websocket.send(JSON.stringify({
        op: 2,
        d: {
          token: config.token,
          intents: 1,
          properties: { os: "wuxi1337", browser: "gokalp1337", device: "" },
          zero_rtt: true,
          guild_subscriptions: false,
          large_threshold: 10
        }
      }));
    };
  } catch (e) {
    setTimeout(connectWebSocket, 3000);
  }
};

const reconnect = () => {
  clearInterval(state.heartbeatInterval);
  state.websocket?.terminate();
  setTimeout(connectTLS, 3000);
};

const connectTLS = () => {
  try {
    state.tlsSocket?.destroy();
    state.tlsSocket = tls.connect({
      host: 'canary.discord.com',
      port: 8443,
      minVersion: 'TLSv1.2',
      rejectUnauthorized: false,
      zeroRtt: true,
      servername: 'canary.discord.com',
      keepAlive: true,
      session: state.sessionCache.get('canary.discord.com')
    });
    
    state.tlsSocket.setNoDelay(true);
    state.tlsSocket.setKeepAlive(true, 5000);
    state.tlsSocket.on('data', handleData);
    state.tlsSocket.on('end', () => setTimeout(connectTLS, 3000));
    state.tlsSocket.on('error', () => setTimeout(connectTLS, 3000));
    state.tlsSocket.on('session', session => state.sessionCache.set('canary.discord.com', session));
    
    state.tlsSocket.once('secureConnect', () => {
      connectWebSocket();
      refreshMfaToken();
      setInterval(refreshMfaToken, 90000); // 90 seconds
      setInterval(() => request('HEAD', '/').catch(() => {}), 3000); // Keep-alive
      setInterval(() => {
        if (state.tlsSocket?.writable) {
          state.tlsSocket.write('HEAD / HTTP/1.1\r\nHost: canary.discord.com\r\nConnection: keep-alive\r\n\r\n');
        }
      }, 5000);
    });
  } catch (e) {
    setTimeout(connectTLS, 1000);
  }
};

process.on('uncaughtException', err => console.log('Hata:', err.message));
process.on('unhandledRejection', reason => console.log('Promise hatasÄ±:', reason));

createSession();
connectTLS();
