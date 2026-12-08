const statusColors = {
  booked: 'blue',
  'in-transit': 'orange',
  'out-for-delivery': 'purple',
  delivered: 'green',
  cancelled: 'grey',
};

const prettyStatus = (status = '') => status.replaceAll('-', ' ');

export default function ParcelCard({ trackingId, destinationCity, weightKg, serviceType, status, charge, onCancel }) {
  const color = statusColors[status] || 'grey';
  return (
    <article className="parcel-card">
      <div className="parcel-card-top">
        <div>
          <p className="eyebrow">Tracking ID</p>
          <h3 className="tracking-id">{trackingId}</h3>
        </div>
        <span className={`status-pill status-${color}`}>{prettyStatus(status)}</span>
      </div>
      <div className="parcel-facts">
        <div><span>Destination</span><strong>{destinationCity}</strong></div>
        <div><span>Weight</span><strong>{weightKg} kg</strong></div>
        <div><span>Service</span><strong>{serviceType}{serviceType === 'express' && <em className="express-tag">EXPRESS</em>}</strong></div>
        <div><span>Charge</span><strong>₹{charge}</strong></div>
      </div>
      {status === 'booked' && (
        <div className="parcel-actions">
          <button type="button" className="button button-outline button-small" onClick={() => onCancel?.(trackingId)}>Cancel parcel</button>
        </div>
      )}
    </article>
  );
}
