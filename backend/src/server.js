const http = require('http');
const app = require('./app');
const env = require('./config/env');
const { initSocket } = require('./socket');

const server = http.createServer(app);
initSocket(server);

server.listen(env.PORT, () => {
  console.log(`RideFlow API & WebSocket server running on http://localhost:${env.PORT}`);
});

module.exports = server;
