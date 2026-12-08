const { EventEmitter } = require('node:events');

class ParcelEvents extends EventEmitter {}

module.exports = new ParcelEvents();
