import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function NavBar() {
  const { customer, role, token, logout } = useAuth();
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" to="/" aria-label="SwiftParcel home">
          <span className="brand-mark">S</span>
          <span>swift<span className="brand-light">parcel</span></span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          {token ? (
            <>
              <NavLink to="/book">Book a parcel</NavLink>
              <NavLink to="/my-parcels">My parcels</NavLink>
              {role === 'agent' && <NavLink to="/agent">Agent panel</NavLink>}
              <span className="nav-greeting">Hi, {customer?.name?.split(' ')[0] || 'there'}</span>
              <button type="button" className="button button-quiet button-small" onClick={logout}>Log out</button>
            </>
          ) : <span className="nav-note">Courier booking & tracking</span>}
        </nav>
      </div>
    </header>
  );
}
