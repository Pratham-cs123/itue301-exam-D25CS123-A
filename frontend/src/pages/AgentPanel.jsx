import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const STATUS_FILTERS = ['All', 'booked', 'in-transit', 'out-for-delivery', 'delivered', 'cancelled'];

const STATUS_COLORS = {
  booked: 'blue',
  'in-transit': 'orange',
  'out-for-delivery': 'purple',
  delivered: 'green',
  cancelled: 'grey',
};

const NEXT_STATUS = {
  booked: 'in-transit',
  'in-transit': 'out-for-delivery',
  'out-for-delivery': 'delivered',
};

const NEXT_STATUS_LABEL = {
  'in-transit': 'Mark in transit',
  'out-for-delivery': 'Mark out for delivery',
  delivered: 'Mark delivered',
};

const readableStatus = (status = '') => status.replaceAll('-', ' ');

function formatBookingDate(dateValue) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function AgentPanel() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('parcels');
  const [parcels, setParcels] = useState([]);
  const [hubs, setHubs] = useState([]);
  const [loadingParcels, setLoadingParcels] = useState(true);
  const [loadingHubs, setLoadingHubs] = useState(true);
  const [parcelsError, setParcelsError] = useState('');
  const [hubsError, setHubsError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [hubSearchQuery, setHubSearchQuery] = useState('');
  const [updatingParcelId, setUpdatingParcelId] = useState('');
  const [confirmHubAction, setConfirmHubAction] = useState(null);
  const [updatingHubId, setUpdatingHubId] = useState('');
  const [showAddHub, setShowAddHub] = useState(false);
  const [addingHub, setAddingHub] = useState(false);
  const [newHub, setNewHub] = useState({ name: '', city: '', pincode: '', isOperational: true });
  const [feedback, setFeedback] = useState(null);

  const handleUnauthorized = useCallback(() => {
    logout();
    navigate('/', { replace: true });
  }, [logout, navigate]);

  const loadParcels = useCallback(async () => {
    setLoadingParcels(true);
    setParcelsError('');
    try {
      const response = await fetch(`${API_URL}/parcels`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Unable to load parcels.');
      }
      setParcels(body.data.parcels || []);
    } catch (error) {
      setParcelsError(error.message || 'Unable to load parcels.');
    } finally {
      setLoadingParcels(false);
    }
  }, [token, handleUnauthorized]);

  const loadHubs = useCallback(async () => {
    setLoadingHubs(true);
    setHubsError('');
    try {
      const response = await fetch(`${API_URL}/hubs`);
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Unable to load hubs.');
      }
      setHubs(body.data.hubs || []);
    } catch (error) {
      setHubsError(error.message || 'Unable to load hubs.');
    } finally {
      setLoadingHubs(false);
    }
  }, []);

  useEffect(() => {
    loadParcels();
    loadHubs();
  }, [loadParcels, loadHubs]);

  const summary = useMemo(() => ({
    totalParcels: parcels.length,
    inTransitParcels: parcels.filter((parcel) => parcel.status === 'in-transit').length,
    deliveredParcels: parcels.filter((parcel) => parcel.status === 'delivered').length,
    activeHubs: hubs.filter((hub) => hub.isOperational).length,
    totalHubs: hubs.length,
  }), [parcels, hubs]);

  const filteredParcels = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return parcels.filter((parcel) => {
      const matchesStatus = statusFilter === 'All' || parcel.status === statusFilter;
      const matchesSearch = !normalizedSearch
        || parcel.trackingId.toLowerCase().includes(normalizedSearch)
        || (parcel.destinationCity || '').toLowerCase().includes(normalizedSearch)
        || (parcel.customerId?.name || '').toLowerCase().includes(normalizedSearch)
        || (parcel.originHubId?.name || '').toLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesSearch;
    });
  }, [parcels, searchQuery, statusFilter]);

  const filteredHubs = useMemo(() => {
    const normalizedSearch = hubSearchQuery.trim().toLowerCase();
    return hubs.filter((hub) => {
      if (!normalizedSearch) return true;
      return hub.name.toLowerCase().includes(normalizedSearch)
        || hub.city.toLowerCase().includes(normalizedSearch)
        || (hub.pincode || '').toLowerCase().includes(normalizedSearch);
    });
  }, [hubs, hubSearchQuery]);

  async function handleAdvanceStatus(parcel) {
    const nextStatus = NEXT_STATUS[parcel.status];
    if (!nextStatus) return;

    setUpdatingParcelId(parcel._id);
    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/parcels/${parcel._id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Could not update parcel status.');
      }
      const updated = body.data.parcel;
      setParcels((current) => current.map((item) => (item._id === parcel._id ? { ...item, ...updated } : item)));
      setFeedback({
        type: 'success',
        message: `Parcel ${parcel.trackingId} moved to ${readableStatus(updated.status)}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Could not update parcel status.',
      });
    } finally {
      setUpdatingParcelId('');
    }
  }

  async function handleToggleHub(hub) {
    const targetOperational = !hub.isOperational;
    setUpdatingHubId(hub._id);
    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/hubs/${hub._id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isOperational: targetOperational }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Could not update hub status.');
      }
      const updatedHub = body.data.hub;
      setHubs((current) => current.map((item) => (item._id === hub._id ? updatedHub : item)));
      setConfirmHubAction(null);
      setFeedback({
        type: 'success',
        message: `${updatedHub.name} is now ${updatedHub.isOperational ? 'active' : 'inactive'}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Could not update hub status.',
      });
    } finally {
      setUpdatingHubId('');
    }
  }

  async function handleAddHub(event) {
    event.preventDefault();
    setAddingHub(true);
    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/hubs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newHub),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Could not add hub.');
      }
      const createdHub = body.data.hub;
      setHubs((current) => [...current, createdHub].sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name)));
      setNewHub({ name: '', city: '', pincode: '', isOperational: true });
      setShowAddHub(false);
      setFeedback({
        type: 'success',
        message: `Hub ${createdHub.name} added.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Could not add hub.',
      });
    } finally {
      setAddingHub(false);
    }
  }

  async function handleRemoveHub(hub) {
    setUpdatingHubId(hub._id);
    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/hubs/${hub._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.message || 'Could not remove hub.');
      }
      setHubs((current) => current.filter((item) => item._id !== hub._id));
      setConfirmHubAction(null);
      setFeedback({
        type: 'success',
        message: `Hub ${hub.name} removed.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Could not remove hub.',
      });
    } finally {
      setUpdatingHubId('');
    }
  }

  return (
    <section className="content-wrap">
      <header className="page-intro">
        <h1>Agent panel</h1>
        <p>Manage parcel deliveries and hub operational status.</p>
      </header>

      <section className="summary-grid" aria-label="Operations summary">
        <article className="panel summary-card">
          <span className="field-label">Total parcels</span>
          <strong>{summary.totalParcels}</strong>
        </article>
        <article className="panel summary-card">
          <span className="field-label">In transit</span>
          <strong>{summary.inTransitParcels}</strong>
        </article>
        <article className="panel summary-card">
          <span className="field-label">Delivered</span>
          <strong>{summary.deliveredParcels}</strong>
        </article>
        <article className="panel summary-card">
          <span className="field-label">Active hubs</span>
          <strong>{summary.activeHubs} / {summary.totalHubs}</strong>
        </article>
      </section>

      <nav className="agent-tabs" role="tablist" aria-label="Agent management sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'parcels'}
          className={`agent-tab ${activeTab === 'parcels' ? 'active' : ''}`}
          onClick={() => setActiveTab('parcels')}
        >
          Parcel management
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hubs'}
          className={`agent-tab ${activeTab === 'hubs' ? 'active' : ''}`}
          onClick={() => setActiveTab('hubs')}
        >
          Hub management
        </button>
      </nav>

      {feedback && (
        <p
          className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'} agent-feedback`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </p>
      )}

      {activeTab === 'parcels' && (
        <section role="tabpanel" aria-label="Parcel management">
          <div className="agent-controls">
            <label className="search-label">
              Search tracking ID
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="e.g. SP17..., Mumbai, Alice"
              />
            </label>
            <label className="filter-label">
              Status
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                {STATUS_FILTERS.map((status) => (
                  <option key={status} value={status}>
                    {status === 'All' ? 'All statuses' : readableStatus(status)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="button button-outline"
              onClick={loadParcels}
              disabled={loadingParcels}
            >
              {loadingParcels ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {loadingParcels && <p className="loading-panel" role="status">Loading parcels...</p>}

          {!loadingParcels && parcelsError && (
            <div className="panel empty-state">
              <p className="alert alert-error" role="alert">{parcelsError}</p>
              <div className="parcel-actions">
                <button type="button" className="button button-outline button-small" onClick={loadParcels}>
                  Retry
                </button>
              </div>
            </div>
          )}

          {!loadingParcels && !parcelsError && filteredParcels.length === 0 && (
            <section className="empty-state">
              <h2>{parcels.length ? 'No parcels match the current filters.' : 'No parcels available.'}</h2>
            </section>
          )}

          {!loadingParcels && !parcelsError && filteredParcels.length > 0 && (
            <div className="parcel-list">
              {filteredParcels.map((parcel) => {
                const color = STATUS_COLORS[parcel.status] || 'grey';
                const nextStatus = NEXT_STATUS[parcel.status];
                const isUpdating = updatingParcelId === parcel._id;

                return (
                  <article key={parcel._id} className="parcel-card">
                    <div className="parcel-card-top">
                      <div>
                        <span className="field-label">Tracking ID</span>
                        <h2 className="tracking-id">{parcel.trackingId}</h2>
                      </div>
                      <span className={`status-pill status-${color}`}>{readableStatus(parcel.status)}</span>
                    </div>

                    <dl className="parcel-facts agent-parcel-facts">
                      <div>
                        <dt>Customer</dt>
                        <dd>{parcel.customerId?.name || 'Unknown'}</dd>
                        {parcel.customerId?.email && (
                          <span className="parcel-subtext">{parcel.customerId.email}</span>
                        )}
                      </div>
                      <div>
                        <dt>Origin hub</dt>
                        <dd>{parcel.originHubId?.name || 'Unknown'}</dd>
                        {parcel.originHubId?.city && (
                          <span className="parcel-subtext">{parcel.originHubId.city}</span>
                        )}
                      </div>
                      <div>
                        <dt>Destination</dt>
                        <dd>{parcel.destinationCity}</dd>
                      </div>
                      <div>
                        <dt>Weight</dt>
                        <dd>{parcel.weightKg} kg</dd>
                      </div>
                      <div>
                        <dt>Delivery type</dt>
                        <dd>
                          {parcel.serviceType}
                          {parcel.serviceType === 'express' && <span className="express-tag">EXPRESS</span>}
                        </dd>
                      </div>
                      <div>
                        <dt>Booked on</dt>
                        <dd>{formatBookingDate(parcel.createdAt)}</dd>
                      </div>
                      <div>
                        <dt>Charge</dt>
                        <dd>{'\u20B9'}{parcel.charge}</dd>
                      </div>
                    </dl>

                    <div className="parcel-actions">
                      {nextStatus ? (
                        <button
                          type="button"
                          className="button button-primary button-small"
                          disabled={isUpdating}
                          onClick={() => handleAdvanceStatus(parcel)}
                        >
                          {isUpdating ? 'Updating...' : NEXT_STATUS_LABEL[nextStatus]}
                        </button>
                      ) : (
                        <span className="parcel-status-note">
                          {parcel.status === 'delivered' ? 'Delivered (final status)' : 'Cancelled (cannot update)'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'hubs' && (
        <section role="tabpanel" aria-label="Hub management">
          <div className="agent-controls">
            <label className="search-label">
              Search hubs
              <input
                type="search"
                value={hubSearchQuery}
                onChange={(event) => setHubSearchQuery(event.target.value)}
                placeholder="Search hub name, city, or pincode..."
              />
            </label>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setShowAddHub((open) => !open)}
            >
              {showAddHub ? 'Close form' : 'Add hub'}
            </button>
            <button
              type="button"
              className="button button-outline"
              onClick={loadHubs}
              disabled={loadingHubs}
            >
              {loadingHubs ? 'Refreshing...' : 'Refresh hubs'}
            </button>
          </div>

          {showAddHub && (
            <section className="panel add-hub-panel" aria-label="Add a new hub">
              <h2>Add new hub</h2>
              <form className="form-stack" onSubmit={handleAddHub}>
                <div className="form-grid">
                  <label>
                    Hub name
                    <input
                      name="name"
                      value={newHub.name}
                      onChange={(event) => setNewHub({ ...newHub, name: event.target.value })}
                      required
                      maxLength={100}
                      placeholder="e.g. Rajkot Hub"
                    />
                  </label>
                  <label>
                    City
                    <input
                      name="city"
                      value={newHub.city}
                      onChange={(event) => setNewHub({ ...newHub, city: event.target.value })}
                      required
                      maxLength={80}
                      placeholder="e.g. Rajkot"
                    />
                  </label>
                  <label>
                    Pincode
                    <input
                      name="pincode"
                      value={newHub.pincode}
                      onChange={(event) => setNewHub({ ...newHub, pincode: event.target.value })}
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      placeholder="e.g. 360001"
                    />
                  </label>
                  <label>
                    Operational status
                    <select
                      name="isOperational"
                      value={newHub.isOperational ? 'true' : 'false'}
                      onChange={(event) => setNewHub({ ...newHub, isOperational: event.target.value === 'true' })}
                    >
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </label>
                </div>
                <div className="add-hub-actions">
                  <button type="submit" className="button button-primary button-small" disabled={addingHub}>
                    {addingHub ? 'Adding...' : 'Create hub'}
                  </button>
                  <button
                    type="button"
                    className="button button-quiet button-small"
                    disabled={addingHub}
                    onClick={() => setShowAddHub(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          {loadingHubs && <p className="loading-panel" role="status">Loading hubs...</p>}

          {!loadingHubs && hubsError && (
            <div className="panel empty-state">
              <p className="alert alert-error" role="alert">{hubsError}</p>
              <div className="parcel-actions">
                <button type="button" className="button button-outline button-small" onClick={loadHubs}>
                  Retry
                </button>
              </div>
            </div>
          )}

          {!loadingHubs && !hubsError && filteredHubs.length === 0 && (
            <section className="empty-state">
              <h2>{hubs.length ? 'No hubs match your search.' : 'No hubs available.'}</h2>
            </section>
          )}

          {!loadingHubs && !hubsError && filteredHubs.length > 0 && (
            <div className="hub-list">
              {filteredHubs.map((hub) => {
                const isConfirmingToggle = confirmHubAction?.id === hub._id && confirmHubAction?.type === 'toggle';
                const isConfirmingRemove = confirmHubAction?.id === hub._id && confirmHubAction?.type === 'remove';
                const isUpdating = updatingHubId === hub._id;
                const nextAction = hub.isOperational ? 'inactive' : 'active';

                return (
                  <article key={hub._id} className="panel hub-card">
                    <div className="hub-card-main">
                      <div>
                        <h2>{hub.name}</h2>
                        <p className="parcel-subtext">{hub.city} — {hub.pincode}</p>
                      </div>
                      <span className={`status-pill ${hub.isOperational ? 'status-green' : 'status-grey'}`}>
                        {hub.isOperational ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="hub-card-actions">
                      {!isConfirmingToggle && !isConfirmingRemove && (
                        <>
                          <button
                            type="button"
                            className="button button-outline button-small"
                            disabled={isUpdating}
                            onClick={() => setConfirmHubAction({ id: hub._id, type: 'toggle' })}
                          >
                            {hub.isOperational ? 'Deactivate hub' : 'Activate hub'}
                          </button>
                          <button
                            type="button"
                            className="button button-danger button-small"
                            disabled={isUpdating}
                            onClick={() => setConfirmHubAction({ id: hub._id, type: 'remove' })}
                          >
                            Remove hub
                          </button>
                        </>
                      )}

                      {isConfirmingToggle && (
                        <div className="confirm-inline" role="group" aria-label={`Confirm status change for ${hub.name}`}>
                          <span className="confirm-prompt">Mark {hub.name} as {nextAction}?</span>
                          <button
                            type="button"
                            className="button button-primary button-small"
                            disabled={isUpdating}
                            onClick={() => handleToggleHub(hub)}
                          >
                            {isUpdating ? 'Updating...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            className="button button-quiet button-small"
                            disabled={isUpdating}
                            onClick={() => setConfirmHubAction(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {isConfirmingRemove && (
                        <div className="confirm-inline" role="group" aria-label={`Confirm removal for ${hub.name}`}>
                          <span className="confirm-prompt">Remove {hub.name}?</span>
                          <button
                            type="button"
                            className="button button-danger-solid button-small"
                            disabled={isUpdating}
                            onClick={() => handleRemoveHub(hub)}
                          >
                            {isUpdating ? 'Removing...' : 'Confirm remove'}
                          </button>
                          <button
                            type="button"
                            className="button button-quiet button-small"
                            disabled={isUpdating}
                            onClick={() => setConfirmHubAction(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </section>
  );
}
