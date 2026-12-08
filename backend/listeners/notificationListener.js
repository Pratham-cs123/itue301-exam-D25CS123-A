const parcelEvents = require('../events/parcelEvents');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

parcelEvents.on('parcel-booked', async ({ trackingId, destinationCity, email }) => {
  try {
    const started = new Date().toISOString();
    console.log(`[NOTIFY] start ${started} trackingId=${trackingId} to=${email}`);
    await delay(2000);
    console.log(`[NOTIFY] done ${new Date().toISOString()} trackingId=${trackingId} destination=${destinationCity}`);
  } catch (error) {
    console.error(`[NOTIFY] failed ${new Date().toISOString()} trackingId=${trackingId}`, error.message);
  }
});
