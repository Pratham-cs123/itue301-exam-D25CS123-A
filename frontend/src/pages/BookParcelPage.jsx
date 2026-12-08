import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const BASE_FEE = 50;
const RATE_PER_KG = 20;
const EXPRESS_MULTIPLIER = 1.5;

function formatAmount(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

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
  const hasWeight = Number.isFinite(weight) && weight > 0;
  const isExpress = form.serviceType === 'express';

  const appliedBase = hasWeight ? BASE_FEE : 0;
  const weightCharge = hasWeight ? Math.round(RATE_PER_KG * weight * 100) / 100 : 0;
  const subtotal = hasWeight ? Math.round((appliedBase + weightCharge) * 100) / 100 : 0;
  const estimate = hasWeight ? Math.round(isExpress ? subtotal * EXPRESS_MULTIPLIER : subtotal) : 0;
  const expressSurcharge = hasWeight && isExpress ? Math.round((estimate - subtotal) * 100) / 100 : 0;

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
    <section className="booking-wrap">
      <header className="page-intro">
        <h1>Book a parcel</h1>
        <p>Choose an origin hub and enter the parcel details.</p>
      </header>

      <div className="booking-layout">
        <section className="panel booking-panel">
          <form className="form-stack" onSubmit={submit}>
            <label>
              Origin hub
              <select name="originHubId" value={form.originHubId} onChange={update} required disabled={loadingHubs || hubs.length === 0}>
                <option value="">{loadingHubs ? 'Loading hubs...' : hubs.length ? 'Choose a hub' : 'No operational hubs available'}</option>
                {hubs.map((hub) => (
                  <option key={hub._id} value={hub._id}>
                    {hub.name} ({hub.city}{hub.pincode ? ` - ${hub.pincode}` : ''})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Destination city
              <input name="destinationCity" value={form.destinationCity} onChange={update} required maxLength={80} placeholder="e.g. Mumbai" />
            </label>

            <div className="form-grid">
              <label>
                Weight (kg)
                <input name="weightKg" type="number" value={form.weightKg} onChange={update} required min="0.1" max="30" step="0.1" placeholder="e.g. 2" />
                <span className="field-hint">Allowed range: 0.1 to 30 kg</span>
              </label>

              <label>
                Service type
                <select name="serviceType" value={form.serviceType} onChange={update}>
                  <option value="standard">Standard (1×)</option>
                  <option value="express">Express (1.5×)</option>
                </select>
              </label>
            </div>

            <div className="estimate-box" aria-live="polite">
              <div>
                <p className="estimate-title">Estimated charge:</p>
                <p className="estimate-formula">
                  {hasWeight
                    ? `₹${BASE_FEE} base + ₹${formatAmount(weightCharge)} (${formatAmount(weight)} kg × ₹${RATE_PER_KG})${isExpress ? ' × 1.5 express' : ''}`
                    : `₹${BASE_FEE} base + ₹${RATE_PER_KG}/kg${isExpress ? ' × 1.5 express' : ''}`}
                </p>
              </div>
              <strong className="estimate-total">{'\u20B9'}{estimate}</strong>
            </div>

            {error && <p className="alert alert-error" role="alert">{error}</p>}
            {trackingId && <p className="alert alert-success" role="status">Parcel booked. Tracking ID: <strong>{trackingId}</strong></p>}

            <button className="button button-primary button-wide" type="submit" disabled={submitting || loadingHubs || hubs.length === 0}>
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </form>
        </section>

        <aside className="panel pricing-panel" aria-label="Pricing rules and cost breakup">
          <h2>Pricing Rules</h2>
          <dl className="pricing-list">
            <div>
              <dt>Base Fee</dt>
              <dd>{'\u20B9'}{BASE_FEE}</dd>
            </div>
            <div>
              <dt>Per Kilogram</dt>
              <dd>{'\u20B9'}{RATE_PER_KG} / kg</dd>
            </div>
            <div>
              <dt>Express Multiplier</dt>
              <dd>{EXPRESS_MULTIPLIER}×</dd>
            </div>
          </dl>

          <div className="breakup-section">
            <h3>Cost Breakup</h3>
            <dl className="pricing-list breakup-list">
              <div>
                <dt>Base fee</dt>
                <dd>{'\u20B9'}{appliedBase}</dd>
              </div>
              <div>
                <dt>Weight charge ({hasWeight ? formatAmount(weight) : 0} kg × {'\u20B9'}{RATE_PER_KG})</dt>
                <dd>{'\u20B9'}{formatAmount(weightCharge)}</dd>
              </div>
              <div>
                <dt>Subtotal</dt>
                <dd>{'\u20B9'}{formatAmount(subtotal)}</dd>
              </div>
              <div>
                <dt>{isExpress ? `Express surcharge (${EXPRESS_MULTIPLIER}×)` : 'Service type (Standard 1×)'}</dt>
                <dd>{isExpress && hasWeight ? `+ \u20B9${formatAmount(expressSurcharge)}` : '\u20B90'}</dd>
              </div>
              <div className="breakup-total-row">
                <dt>Total Estimated Charge</dt>
                <dd>{'\u20B9'}{estimate}</dd>
              </div>
            </dl>
          </div>

          <p className="pricing-note">
            Final charges are verified on the server at booking time and a unique SP tracking ID is issued immediately.
          </p>
        </aside>
      </div>
    </section>
  );
}
