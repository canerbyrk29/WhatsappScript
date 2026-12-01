const http = require('http');
const config = require('./src/config/env');
const db = require('./src/config/database');
const createApp = require('./src/app');

async function startServer(customPort = config.port) {
  await db.init();
  const app = createApp();
  const server = http.createServer(app);

  return new Promise((resolve, reject) => {
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE' && customPort !== 0) {
        server.listen(0, config.host, () => {
          const addr = server.address();
          resolve({ server, port: addr.port, host: config.host });
        });
      } else {
        reject(err);
      }
    });

    server.listen(customPort, config.host, () => {
      const addr = server.address();
      resolve({ server, port: addr.port, host: config.host });
    });
  });
}

if (require.main === module) {
  startServer()
    .then(({ host, port }) => {
      console.log('================================================================');
      console.log(` OmniAssist MVC Sunucusu Hazır: http://${host}:${port}`);
      console.log(` WhatsApp Webhook : http://${host}:${port}/webhooks/whatsapp`);
      console.log(` Instagram Webhook: http://${host}:${port}/webhooks/instagram`);
      console.log(` Domain yoksa ngrok: ngrok http ${port}`);
      console.log('================================================================');
    })
    .catch((err) => {
      console.error('Sunucu başlatılamadı:', err);
      process.exit(1);
    });
}

module.exports = { startServer };
