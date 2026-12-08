const NodeCache = require('node-cache');

// 60 second default TTL, applied per-key on set()
const cache = new NodeCache({ stdTTL: 60, checkperiod: 30 });

module.exports = cache;
