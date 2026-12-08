import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ParcelCard from '../components/ParcelCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
const statuses = ['All', 'booked', 'in-transit', 'out-for-delivery', 'delivered', 'cancelled'];

export default function MyParcelsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [parcels, setParcels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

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

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredParcels = parcels.filter((parcel) => {
    const matchesStatus = statusFilter === 'All' || parcel.status === statusFilter;
    const matchesSearch = !normalizedSearch
      || parcel.trackingId.toLowerCase().includes(normalizedSearch)
      || (parcel.destinationCity || '').toLowerCase().includes(normalizedSearch)
      || (parcel.originHubId?.name || '').toLowerCase().includes(normalizedSearch);
    return matchesStatus && matchesSearch;
  });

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
      if (!response.ok) throw new Error(body.message || 'Could not cancel the booking.');
      setParcels((current) => current.map((parcel) => parcel._id === selected._id ? { ...parcel, ...body.data.parcel } : parcel));
    } catch (requestError) {
      setError(requestError.message || 'Could not cancel the booking.');
    }
  }

  return (
    <section className="content-wrap">
      <header className="page-intro">
        <h1>My parcels</h1>
        <p>Parcels booked with this account.</p>
      </header>
      <div className="agent-controls">
        <label className="search-label">
          Search parcels
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search tracking ID, destination, or hub..."
          />
        </label>
        <label className="filter-label">Status
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {statuses.map((status) => <option key={status} value={status}>{status === 'All' ? 'All statuses' : status.replaceAll('-', ' ')}</option>)}
          </select>
        </label>
      </div>
      {loading && <p className="loading-panel" role="status">Loading parcels...</p>}
      {!loading && error && <p className="alert alert-error" role="alert">{error}</p>}
      {!loading && !error && filteredParcels.length === 0 && (
        <section className="empty-state">
          <h2>{parcels.length ? 'No parcels match your search or status filter.' : "You haven't booked any parcels yet."}</h2>
        </section>
      )}
      {!loading && !error && filteredParcels.length > 0 && (
        <div className="parcel-list">
          {filteredParcels.map((parcel) => <ParcelCard key={parcel._id} {...parcel} onCancel={cancelParcel} />)}
        </div>
      )}
    </section>
  );
}
