require('dotenv').config();
require('./listeners/notificationListener');

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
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
connectDB()
  .then(() => app.listen(port, () => console.log(`[SERVER] SwiftParcel API listening on http://localhost:${port}`)))
  .catch((error) => {
    console.error(`[SERVER] ${error.message}`);
    process.exitCode = 1;
  });

