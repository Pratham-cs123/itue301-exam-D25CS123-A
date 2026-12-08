function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Request body must contain valid JSON.' });
  }
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((item) => item.message);
    return res.status(400).json({ success: false, message: 'Validation failed.', errors });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value';
    return res.status(409).json({ success: false, message: `${field} is already in use.` });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid ${err.path || 'identifier'}.` });
  }
  if (err.name === 'MongooseServerSelectionError' || err.name === 'MongoNetworkError') {
    return res.status(503).json({ success: false, message: 'Database is unavailable. Check the MongoDB connection.' });
  }

  console.error('[ERROR]', err.message);
  const status = err.statusCode || 500;
  return res.status(status).json({ success: false, message: status === 500 ? 'An unexpected server error occurred.' : err.message });
}

module.exports = { notFound, errorHandler };
