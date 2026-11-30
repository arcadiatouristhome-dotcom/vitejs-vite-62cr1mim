
import { useEffect, useState } from 'react';

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User
} from 'firebase/auth';

import {
  collection,
  onSnapshot
} from 'firebase/firestore';

import { auth, authPersistence, db } from './firebase';

import './OwnerPortal.css';

const OWNER_EMAIL = 'arcadiatouristhome@gmail.com';

type Guest = {
  serialNumber?: string;
  dateOfVisit?: string;
  guestName?: string;
  roomNumber?: string | number;
  numberOfGuests?: number | string;
  checkIn?: string;
  checkInDateTime?: string;
  checkOut?: string;
  checkOutDateTime?: string;
};

export default function OwnerPortal() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState(OWNER_EMAIL);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || user.email?.toLowerCase() !== OWNER_EMAIL) {
      setGuests([]);
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, 'guests'),
      (snapshot) => {
        const records = snapshot.docs.map((doc) => ({
          ...doc.data()
        })) as Guest[];

        setGuests(records);
        setLoading(false);
      },
      () => {
        setError('Unable to load guest records. Check Firestore permissions.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (email.trim().toLowerCase() !== OWNER_EMAIL) {
      setError('This account is not authorised for the manager portal.');
      return;
    }

    try {
      await authPersistence;
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      setPassword('');
    } catch {
      setError('Login failed. Please check your email and password.');
    }
  }

  async function handleLogout() {
    await signOut(auth);
    setGuests([]);
  }

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

  const todayBookings = guests.filter((guest) => {
    return String(guest.dateOfVisit || '').startsWith(today);
  }).length;

  const totalGuests = guests.reduce((sum, guest) => {
    return sum + (Number(guest.numberOfGuests) || 0);
  }, 0);

  const totalRooms = 11;

  if (!authChecked) {
    return <div className="owner-loading">Loading manager portal...</div>;
  }

  if (!user) {
    return (
      <div className="owner-login-page">
        <form className="owner-login-card" onSubmit={handleLogin}>
          <h1>ARCADIA HOTEL</h1>
          <h2>Manager Login</h2>
          <p>Private management access</p>

          <label>Email address</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <div className="owner-error">{error}</div>}

          <button type="submit">Login to Manager Portal</button>
        </form>
      </div>
    );
  }

  if (user.email?.toLowerCase() !== OWNER_EMAIL) {
    return (
      <div className="owner-login-page">
        <div className="owner-login-card">
          <h2>Access denied</h2>
          <p>This account does not have manager access.</p>
          <button onClick={handleLogout}>Logout</button>
        </div>
      </div>
    );
  }

  return (
    <div className="owner-dashboard">
      <header className="owner-header">
        <div>
          <h1>ARCADIA HOTEL</h1>
          <p>Management Dashboard</p>
        </div>

        <button onClick={handleLogout}>Logout</button>
      </header>

      <main className="owner-main">
        <h2>Hotel Overview</h2>
        <p>Welcome to the management portal.</p>

        {error && <div className="owner-error">{error}</div>}

        {loading ? (
          <p>Loading hotel information...</p>
        ) : (
          <>
            <section className="owner-stats">
              <div className="owner-stat">
                <span>Total Rooms</span>
                <strong>{totalRooms}</strong>
              </div>

              <div className="owner-stat">
                <span>Total Guest Records</span>
                <strong>{guests.length}</strong>
              </div>

              <div className="owner-stat">
                <span>Today's Bookings</span>
                <strong>{todayBookings}</strong>
              </div>

              <div className="owner-stat">
                <span>Total Registered Guests</span>
                <strong>{totalGuests}</strong>
              </div>
            </section>

            <section className="owner-section">
              <h2>Recent Guest Registrations</h2>

              {guests.length === 0 ? (
                <p>No guest records found.</p>
              ) : (
                <div className="owner-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Serial Number</th>
                        <th>Guest Name</th>
                        <th>Room</th>
                        <th>Date of Visit</th>
                        <th>Guests</th>
                      </tr>
                    </thead>

                    <tbody>
                      {[...guests]
                        .reverse()
                        .slice(0, 20)
                        .map((guest, index) => (
                          <tr key={guest.serialNumber || index}>
                            <td>{guest.serialNumber || '-'}</td>
                            <td>{guest.guestName || '-'}</td>
                            <td>{guest.roomNumber || '-'}</td>
                            <td>{guest.dateOfVisit || '-'}</td>
                            <td>{guest.numberOfGuests || '-'}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
