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
      if (!response.ok) throw new Error(body.message || 'Could not book the parcel.');
      setTrackingId(body.data.parcel.trackingId);
      setForm({ originHubId: '', destinationCity: '', weightKg: '', serviceType: 'standard' });
    } catch (requestError) {
      setError(requestError.message || 'Unable to book the parcel.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="content-wrap">
      <header className="page-intro">
        <h1>Book a parcel</h1>
        <p>Choose an origin hub and enter the parcel details.</p>
      </header>
      <section className="panel booking-panel">
        <form className="form-stack" onSubmit={submit}>
          <div className="form-grid">
            <label>Origin hub
              <select name="originHubId" value={form.originHubId} onChange={update} required disabled={loadingHubs || hubs.length === 0}>
                <option value="">{loadingHubs ? 'Loading hubs...' : hubs.length ? 'Choose a hub' : 'No operational hubs available'}</option>
                {hubs.map((hub) => <option key={hub._id} value={hub._id}>{hub.name} - {hub.city}</option>)}
              </select>
            </label>
            <label>Destination city<input name="destinationCity" value={form.destinationCity} onChange={update} required maxLength={80} /></label>
            <label>Weight (kg)<input name="weightKg" type="number" value={form.weightKg} onChange={update} required min="0.1" max="30" step="0.1" /></label>
            <label>Service type
              <select name="serviceType" value={form.serviceType} onChange={update}>
                <option value="standard">Standard</option>
                <option value="express">Express</option>
              </select>
            </label>
          </div>
          <p className="estimate-row">Estimated charge: <strong>{'\u20B9'}{estimate}</strong></p>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          {trackingId && <p className="alert alert-success" role="status">Parcel booked. Tracking ID: <strong>{trackingId}</strong></p>}
          <button className="button button-primary" type="submit" disabled={submitting || loadingHubs || hubs.length === 0}>
            {submitting ? 'Booking...' : 'Book parcel'}
          </button>
        </form>
      </section>
    </section>
  );
}
