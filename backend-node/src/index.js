import http from 'http';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import { createApp } from './app.js';
import { initializeWebSocket } from './websocket/server.js';

dotenv.config();

await connectDB();

const app = createApp();
const server = http.createServer(app);

const PORT = Number(process.env.PORT || 8000);
const WS_PORT = Number(process.env.WS_PORT || 8001);

initializeWebSocket(server, WS_PORT, PORT);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ API server listening on 0.0.0.0:${PORT}`);
  console.log(`✓ WebSocket server active on 0.0.0.0:${PORT} and 0.0.0.0:${WS_PORT}`);
});
