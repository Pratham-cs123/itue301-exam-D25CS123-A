import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export default function LoginPage() {
  const { token, login } = useAuth();
  const navigate = useNavigate();
  const [isRegistering, setIsRegistering] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (token) return <Navigate to="/my-parcels" replace />;

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (isRegistering) {
        const registerResponse = await fetch(`${API_URL}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        const registerBody = await registerResponse.json();
        if (!registerResponse.ok) throw new Error(registerBody.message || 'Could not create your account.');
      }

      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, password: form.password }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not log in.');
      login(body.data);
      navigate(body.data.role === 'agent' ? '/agent' : '/my-parcels', { replace: true });
    } catch (requestError) {
      setError(requestError.message || 'Unable to connect. Check that the API is running.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-layout">
      <div className="hero-copy">
        <div className="hero-label"><span className="live-dot" /> YOUR DELIVERY, IN MOTION</div>
        <h1>Good things<br />are <span>on their way.</span></h1>
        <p>Book a delivery in a few clicks, then follow its journey from hub to doorstep.</p>
        <div className="hero-note"><span className="note-icon">↗</span><span>Reliable routes across Gujarat<br /><strong>Clear updates at every step</strong></span></div>
      </div>
      <div className="panel auth-card">
        <div className="card-heading">
          <div className="card-icon">{isRegistering ? '＋' : '→'}</div>
          <p className="eyebrow">{isRegistering ? 'GET STARTED' : 'WELCOME BACK'}</p>
          <h2>{isRegistering ? 'Create your account' : 'Sign in to SwiftParcel'}</h2>
          <p className="muted">{isRegistering ? 'A smoother delivery starts right here.' : 'Your parcels are just a sign-in away.'}</p>
        </div>
        <form className="form-stack" onSubmit={submit}>
          {isRegistering && (
            <>
              <label>Full name<input name="name" autoComplete="name" value={form.name} onChange={update} required maxLength={80} placeholder="Aarav Shah" /></label>
              <label>Phone <span className="optional">optional</span><input name="phone" autoComplete="tel" value={form.phone} onChange={update} placeholder="+91 98765 43210" /></label>
            </>
          )}
          <label>Email address<input name="email" type="email" autoComplete="email" value={form.email} onChange={update} required placeholder="you@example.com" /></label>
          <label>Password<input name="password" type="password" autoComplete={isRegistering ? 'new-password' : 'current-password'} value={form.password} onChange={update} required minLength={isRegistering ? 8 : 1} placeholder={isRegistering ? 'At least 8 characters' : 'Enter your password'} /></label>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          <button className="button button-primary button-wide" disabled={loading} type="submit">{loading ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'} <span>→</span></button>
        </form>
        <p className="switch-auth">{isRegistering ? 'Already have an account?' : 'New to SwiftParcel?'} <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); }}> {isRegistering ? 'Sign in' : 'Create an account'}</button></p>
      </div>
    </section>
  );
}
