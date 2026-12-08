import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

function renderApp(initialEntries = ['/'], authSession = null) {
  localStorage.clear();
  if (authSession) {
    localStorage.setItem('swiftparcel-auth', JSON.stringify(authSession));
  }
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const sampleHubs = [
  { _id: 'hub1', name: 'Ahmedabad Central', city: 'Ahmedabad', pincode: '380001', isOperational: true },
  { _id: 'hub2', name: 'Surat South', city: 'Surat', pincode: '395003', isOperational: false },
];

const sampleParcels = [
  {
    _id: 'p1',
    trackingId: 'SP1001',
    customerId: { _id: 'c1', name: 'Alice Customer', email: 'alice@example.com' },
    originHubId: { _id: 'hub1', name: 'Ahmedabad Central', city: 'Ahmedabad' },
    destinationCity: 'Mumbai',
    weightKg: 2.5,
    serviceType: 'express',
    charge: 150,
    status: 'booked',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    _id: 'p2',
    trackingId: 'SP1002',
    customerId: { _id: 'c2', name: 'Bob Customer', email: 'bob@example.com' },
    originHubId: { _id: 'hub1', name: 'Ahmedabad Central', city: 'Ahmedabad' },
    destinationCity: 'Delhi',
    weightKg: 1.0,
    serviceType: 'standard',
    charge: 70,
    status: 'delivered',
    createdAt: '2026-12-02T10:00:00.000Z',
  },
];

describe('SwiftParcel Agent Module Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('allows agent login and navigates to lazy-loaded Agent Panel', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.endsWith('/auth/login')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              token: 'agent-jwt',
              role: 'agent',
              customer: { id: 'a1', name: 'Ops Agent', email: 'agent@example.com', role: 'agent' },
            },
          }),
        });
      }
      if (url.endsWith('/parcels')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcels: sampleParcels } }),
        });
      }
      if (url.endsWith('/hubs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: sampleHubs } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/']);

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'agent@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('heading', { name: /agent panel/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /agent panel/i })).toBeInTheDocument();
    expect(await screen.findByText('SP1001')).toBeInTheDocument();
    expect(screen.getByText('Alice Customer')).toBeInTheDocument();
  });

  it('prevents customers from opening the Agent Panel and redirects to /my-parcels', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { parcels: [] } }),
    });

    renderApp(['/agent'], {
      token: 'customer-jwt',
      role: 'customer',
      customer: { id: 'c1', name: 'Alice', role: 'customer' },
    });

    expect(await screen.findByRole('heading', { name: /my parcels/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /agent panel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /agent panel/i })).not.toBeInTheDocument();
  });

  it('loads parcels, shows loading/empty states, updates parcel status immediately, and displays API errors', async () => {
    let parcelState = JSON.parse(JSON.stringify(sampleParcels));

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      if (url.endsWith('/parcels') && (!options.method || options.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcels: parcelState } }),
        });
      }
      if (url.endsWith('/hubs') && (!options.method || options.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: sampleHubs } }),
        });
      }
      if (url.endsWith('/parcels/p1/status') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        if (parcelState[0].status === 'in-transit') {
          return Promise.resolve({
            ok: false,
            status: 400,
            json: async () => ({ success: false, message: 'Invalid status transition simulated.' }),
          });
        }
        parcelState = parcelState.map((p) => (p._id === 'p1' ? { ...p, status: body.status } : p));
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcel: parcelState[0] } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/agent'], {
      token: 'agent-jwt',
      role: 'agent',
      customer: { id: 'a1', name: 'Ops Agent', role: 'agent' },
    });

    expect(screen.getByText(/loading parcels/i)).toBeInTheDocument();
    expect(await screen.findByText('SP1001')).toBeInTheDocument();
    expect(screen.getByText('SP1002')).toBeInTheDocument();

    // Advance SP1001 from booked -> in-transit
    fireEvent.click(screen.getByRole('button', { name: /mark in transit/i }));

    expect(await screen.findByText(/parcel sp1001 moved to in transit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mark out for delivery/i })).toBeInTheDocument();

    // Trigger simulated API error on next transition
    fireEvent.click(screen.getByRole('button', { name: /mark out for delivery/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid status transition simulated.');

    // Filter to empty result and verify empty state
    fireEvent.change(screen.getByLabelText(/search tracking id/i), { target: { value: 'NONEXISTENT' } });
    expect(screen.getByText(/no parcels match the current filters/i)).toBeInTheDocument();
  });

  it('toggles hub operational status with confirmation and handles empty/error API states without crashing', async () => {
    let hubsState = JSON.parse(JSON.stringify(sampleHubs));

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      if (url.endsWith('/parcels')) {
        return Promise.resolve({
          ok: false,
          status: 500,
          json: async () => ({ success: false, message: 'Database unavailable.' }),
        });
      }
      if (url.endsWith('/hubs') && (!options.method || options.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: hubsState } }),
        });
      }
      if (url.endsWith('/hubs/hub1') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        hubsState = hubsState.map((h) => (h._id === 'hub1' ? { ...h, isOperational: body.isOperational } : h));
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hub: hubsState[0] } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/agent'], {
      token: 'agent-jwt',
      role: 'agent',
      customer: { id: 'a1', name: 'Ops Agent', role: 'agent' },
    });

    // Parcel API failure renders error alert without crashing
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable.');

    // Switch to Hub management tab
    fireEvent.click(screen.getByRole('tab', { name: /hub management/i }));
    expect(await screen.findByText('Ahmedabad Central')).toBeInTheDocument();
    expect(screen.getByText('Surat South')).toBeInTheDocument();

    // Click Deactivate hub -> shows confirmation -> Confirm
    fireEvent.click(screen.getByRole('button', { name: /deactivate hub/i }));
    expect(screen.getByText(/mark ahmedabad central as inactive/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(screen.getByText(/ahmedabad central is now inactive/i)).toBeInTheDocument();
    });
  });

  it('renders empty state when backend returns zero parcels and zero hubs', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.endsWith('/parcels')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcels: [] } }),
        });
      }
      if (url.endsWith('/hubs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: [] } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/agent'], {
      token: 'agent-jwt',
      role: 'agent',
      customer: { id: 'a1', name: 'Ops Agent', role: 'agent' },
    });

    expect(await screen.findByText(/no parcels available/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /hub management/i }));
    expect(await screen.findByText(/no hubs available/i)).toBeInTheDocument();
  });

  it('displays live pricing rules and cost breakup on the booking page', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.endsWith('/hubs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: sampleHubs } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/book'], {
      token: 'customer-jwt',
      role: 'customer',
      customer: { id: 'c1', name: 'Alice', role: 'customer' },
    });

    expect(await screen.findByRole('heading', { name: /pricing rules/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /cost breakup/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/weight \(kg\)/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/service type/i), { target: { value: 'express' } });

    expect(screen.getByText(/₹50 base \+ ₹40 \(2 kg × ₹20\) × 1\.5 express/i)).toBeInTheDocument();
    expect(screen.getByText('+ ₹45')).toBeInTheDocument();
    expect(screen.getAllByText('₹135').length).toBeGreaterThanOrEqual(2);
  });

  it('filters My Parcels using the search bar', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.endsWith('/parcels/my')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcels: sampleParcels } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/my-parcels'], {
      token: 'customer-jwt',
      role: 'customer',
      customer: { id: 'c1', name: 'Alice', role: 'customer' },
    });

    expect(await screen.findByText('SP1001')).toBeInTheDocument();
    expect(screen.getByText('SP1002')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/search parcels/i), { target: { value: 'Delhi' } });
    expect(screen.queryByText('SP1001')).not.toBeInTheDocument();
    expect(screen.getByText('SP1002')).toBeInTheDocument();
  });

  it('allows agent to search, add, and remove hubs', async () => {
    let hubsState = JSON.parse(JSON.stringify(sampleHubs));

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      if (url.endsWith('/parcels')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { parcels: [] } }),
        });
      }
      if (url.endsWith('/hubs') && (!options.method || options.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hubs: hubsState } }),
        });
      }
      if (url.endsWith('/hubs') && options.method === 'POST') {
        const body = JSON.parse(options.body);
        const created = { _id: 'hub3', ...body };
        hubsState = [...hubsState, created];
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({ success: true, data: { hub: created } }),
        });
      }
      if (url.endsWith('/hubs/hub3') && options.method === 'DELETE') {
        const removed = hubsState.find((h) => h._id === 'hub3');
        hubsState = hubsState.filter((h) => h._id !== 'hub3');
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { hub: removed } }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    renderApp(['/agent'], {
      token: 'agent-jwt',
      role: 'agent',
      customer: { id: 'a1', name: 'Ops Agent', role: 'agent' },
    });

    fireEvent.click(screen.getByRole('tab', { name: /hub management/i }));
    expect(await screen.findByText('Ahmedabad Central')).toBeInTheDocument();

    // Add a new hub
    fireEvent.click(screen.getByRole('button', { name: /^add hub$/i }));
    fireEvent.change(screen.getByLabelText(/hub name/i), { target: { value: 'Rajkot Hub' } });
    fireEvent.change(screen.getByLabelText(/^city$/i), { target: { value: 'Rajkot' } });
    fireEvent.change(screen.getByLabelText(/pincode/i), { target: { value: '360001' } });
    fireEvent.click(screen.getByRole('button', { name: /create hub/i }));

    expect(await screen.findByText(/hub rajkot hub added/i)).toBeInTheDocument();
    expect(screen.getByText('Rajkot Hub')).toBeInTheDocument();

    // Search for Rajkot Hub
    fireEvent.change(screen.getByLabelText(/search hubs/i), { target: { value: 'Rajkot' } });
    expect(screen.queryByText('Ahmedabad Central')).not.toBeInTheDocument();
    expect(screen.getByText('Rajkot Hub')).toBeInTheDocument();

    // Remove Rajkot Hub with confirmation
    fireEvent.click(screen.getByRole('button', { name: /remove hub/i }));
    expect(screen.getByText(/remove rajkot hub\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm remove/i }));

    expect(await screen.findByText(/hub rajkot hub removed/i)).toBeInTheDocument();
    expect(screen.queryByText('Rajkot Hub')).not.toBeInTheDocument();
  });
});
