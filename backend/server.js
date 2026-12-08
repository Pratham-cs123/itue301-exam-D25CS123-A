require('dotenv').config();
require('./listeners/notificationListener');

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const hubCache = require('./config/cache');
const requestLogger = require('./middleware/requestLogger');
const { notFound, errorHandler } = require('./middleware/errorHandlers');

const app = express();
app.use(requestLogger);
app.use(express.json({ limit: '1mb' }));
app.use(cors());
app.get('/api/v1/health', (req, res) => res.json({ success: true, message: 'SwiftParcel API is running.' }));
app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/hubs', require('./routes/hubs'));
app.use('/api/v1/parcels', require('./routes/parcels'));
app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT) || 5000;

function startServer() {
  return connectDB()
    .then(() => {
      const server = app.listen(port, () => console.log(`[SERVER] SwiftParcel API listening on http://localhost:${port}`));
      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
          console.error(`[SERVER] Port ${port} is already in use. Stop the existing server or set PORT to another value.`);
        } else {
          console.error(`[SERVER] Could not listen on port ${port}: ${error.message}`);
        }
        hubCache.close();
        mongoose.disconnect()
          .catch((disconnectError) => console.error(`[DB] Disconnect failed: ${disconnectError.message}`))
          .finally(() => { process.exitCode = 1; });
      });
      return server;
    })
    .catch((error) => {
      console.error(`[SERVER] ${error.message}`);
      hubCache.close();
      mongoose.disconnect()
        .catch((disconnectError) => console.error(`[DB] Disconnect failed: ${disconnectError.message}`))
        .finally(() => { process.exitCode = 1; });
    });
}

if (require.main === module) {
  startServer();
}

module.exports = app;

