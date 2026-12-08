import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ParcelCard from '../components/ParcelCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export default function MyParcelsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [parcels, setParcels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    let active = true;
    async function loadParcels() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`${API_URL}/parcels/my`, { headers: { Authorization: `Bearer ${token}` } });
        if (response.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Unable to load your parcels. Please try again.');
        if (active) setParcels(body.data.parcels);
      } catch {
        if (active) setError('Unable to load your parcels. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadParcels();
    return () => { active = false; };
  }, [token, logout, navigate]);

  const filteredParcels = statusFilter === 'All'
    ? parcels
    : parcels.filter((parcel) => parcel.status === statusFilter);

  async function cancelParcel(trackingId) {
    const selected = parcels.find((parcel) => parcel.trackingId === trackingId);
    if (!selected) return;
    try {
      const response = await fetch(`${API_URL}/parcels/${selected._id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not cancel parcel.');
      setParcels((current) => current.map((parcel) => parcel._id === selected._id ? { ...parcel, ...body.data.parcel } : parcel));
    } catch (requestError) {
      setError(requestError.message || 'Could not cancel parcel. Please try again.');
    }
  }

  return (
    <section className="content-wrap">
      <div className="page-intro page-intro-row">
        <div><p className="eyebrow">YOUR DELIVERIES</p><h1>My <span>parcels.</span></h1><p>Every update, all in one place.</p></div>
        <label className="filter-label">Filter by status
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {['All', 'booked', 'in-transit', 'out-for-delivery', 'delivered', 'cancelled'].map((status) => <option key={status} value={status}>{status === 'All' ? 'All statuses' : status.replaceAll('-', ' ')}</option>)}
          </select>
        </label>
      </div>
      {loading && <div className="panel empty-state"><span className="spinner" /> Loading your parcels…</div>}
      {!loading && error && <p className="alert alert-error" role="alert">{error}</p>}
      {!loading && !error && filteredParcels.length === 0 && (
        <div className="panel empty-state"><span className="empty-icon">□</span><h2>{parcels.length ? 'No parcels in this status.' : 'Your next delivery starts here.'}</h2><p>{parcels.length ? 'Choose another filter to see more.' : 'Book a parcel and we’ll keep you posted along the way.'}</p></div>
      )}
      {!loading && !error && filteredParcels.length > 0 && <div className="parcel-list">{filteredParcels.map((parcel) => <ParcelCard key={parcel._id} {...parcel} onCancel={cancelParcel} />)}</div>}
    </section>
  );
}
