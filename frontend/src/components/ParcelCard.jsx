const statusColors = {
  booked: 'blue',
  'in-transit': 'orange',
  'out-for-delivery': 'purple',
  delivered: 'green',
  cancelled: 'grey',
};

const readableStatus = (status = '') => status.replaceAll('-', ' ');

export default function ParcelCard({ trackingId, destinationCity, weightKg, serviceType, status, charge, onCancel }) {
  const color = statusColors[status] || 'grey';

  return (
    <article className="parcel-card">
      <div className="parcel-card-top">
        <div>
          <span className="field-label">Tracking ID</span>
          <h2 className="tracking-id">{trackingId}</h2>
        </div>
        <span className={`status-pill status-${color}`}>{readableStatus(status)}</span>
      </div>
      <dl className="parcel-facts">
        <div><dt>Destination</dt><dd>{destinationCity}</dd></div>
        <div><dt>Weight</dt><dd>{weightKg} kg</dd></div>
        <div><dt>Service</dt><dd>{serviceType}{serviceType === 'express' && <span className="express-tag">EXPRESS</span>}</dd></div>
        <div><dt>Charge</dt><dd>{'\u20B9'}{charge}</dd></div>
      </dl>
      {status === 'booked' && (
        <div className="parcel-actions">
          <button type="button" className="button button-outline button-small" onClick={() => onCancel?.(trackingId)}>Cancel booking</button>
        </div>
      )}
    </article>
  );
}
