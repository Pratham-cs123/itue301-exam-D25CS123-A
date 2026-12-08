import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function NavBar() {
  const { customer, role, token, logout } = useAuth();

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" to="/">SwiftParcel</Link>
        {token && (
          <nav className="nav-links" aria-label="Main navigation">
            {role === 'agent' ? (
              <NavLink to="/agent">Agent panel</NavLink>
            ) : (
              <>
                <NavLink to="/book">Book parcel</NavLink>
                <NavLink to="/my-parcels">My parcels</NavLink>
              </>
            )}
            <span className="nav-greeting">{customer?.name}</span>
            <button type="button" className="button button-quiet button-small" onClick={logout}>Log out</button>
          </nav>
        )}
      </div>
    </header>
  );
}
