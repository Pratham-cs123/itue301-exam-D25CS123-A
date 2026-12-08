import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export default function BookParcelPage() {
  const { token } = useAuth();
  const [hubs, setHubs] = useState([]);
  const [form, setForm] = useState({ originHubId: '', destinationCity: '', weightKg: '', serviceType: 'standard' });
  const [loadingHubs, setLoadingHubs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [trackingId, setTrackingId] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/hubs`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Could not load hubs.');
        if (active) setHubs(body.data.hubs.filter((hub) => hub.isOperational));
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoadingHubs(false); });
    return () => { active = false; };
  }, []);

  const weight = Number(form.weightKg);
  const baseCharge = Number.isFinite(weight) && weight > 0 ? 50 + 20 * weight : 0;
  const estimate = Math.round(form.serviceType === 'express' ? baseCharge * 1.5 : baseCharge);

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
    setTrackingId('');
  }

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setTrackingId('');
    try {
      const response = await fetch(`${API_URL}/parcels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, weightKg: Number(form.weightKg) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not book your parcel.');
      setTrackingId(body.data.parcel.trackingId);
      setForm({ originHubId: '', destinationCity: '', weightKg: '', serviceType: 'standard' });
    } catch (requestError) {
      setError(requestError.message || 'Unable to book parcel.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="content-wrap">
      <div className="page-intro">
        <p className="eyebrow">QUICK BOOKING</p>
        <h1>Send something <span>on its way.</span></h1>
        <p>Tell us where it’s headed. We’ll take it from here.</p>
      </div>
      <div className="panel booking-panel">
        <form className="form-stack" onSubmit={submit}>
          <div className="form-grid">
            <label>Origin hub
              <select name="originHubId" value={form.originHubId} onChange={update} required disabled={loadingHubs || hubs.length === 0}>
                <option value="">{loadingHubs ? 'Loading hubs…' : hubs.length ? 'Choose a hub' : 'No hubs available'}</option>
                {hubs.map((hub) => <option key={hub._id} value={hub._id}>{hub.name} · {hub.city}</option>)}
              </select>
            </label>
            <label>Destination city<input name="destinationCity" value={form.destinationCity} onChange={update} required maxLength={80} placeholder="e.g. Rajkot" /></label>
            <label>Parcel weight<input name="weightKg" type="number" value={form.weightKg} onChange={update} required min="0.1" max="30" step="0.1" placeholder="0.0" /></label>
            <label>Delivery service
              <select name="serviceType" value={form.serviceType} onChange={update}>
                <option value="standard">Standard</option>
                <option value="express">Express · priority delivery</option>
              </select>
            </label>
          </div>
          <div className="estimate-row"><div><p className="eyebrow">ESTIMATED CHARGE</p><p className="estimate-help">Final amount is confirmed when booked.</p></div><strong>₹{estimate}</strong></div>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          {trackingId && <p className="alert alert-success" role="status">Parcel booked! Your tracking ID is <strong>{trackingId}</strong>.</p>}
          <button className="button button-primary button-wide" type="submit" disabled={submitting || loadingHubs || hubs.length === 0}>{submitting ? 'Booking parcel…' : 'Book this parcel'} <span>→</span></button>
        </form>
      </div>
      <p className="form-footnote">Standard: ₹50 + ₹20 per kg <span>·</span> Express: 1.5× standard charge</p>
    </section>
  );
}
