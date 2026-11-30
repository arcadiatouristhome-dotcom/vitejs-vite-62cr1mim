
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User
} from 'firebase/auth';

import { auth, authPersistence } from './firebase';
import GuestRegister from './GuestRegister';
import OwnerPortal from './OwnerPortal';

type Room = {
  number: number;
  type: 'AC' | 'Non-AC';
  occupied: boolean;
};

const initialRooms: Room[] = [
  { number: 101, type: 'Non-AC', occupied: false },
  { number: 102, type: 'Non-AC', occupied: false },
  { number: 103, type: 'Non-AC', occupied: false },
  { number: 104, type: 'AC', occupied: false },
  { number: 105, type: 'AC', occupied: false },
  { number: 106, type: 'AC', occupied: false },
  { number: 107, type: 'AC', occupied: false },
  { number: 108, type: 'Non-AC', occupied: false },
  { number: 109, type: 'Non-AC', occupied: false },
  { number: 110, type: 'Non-AC', occupied: false },
  { number: 111, type: 'AC', occupied: false }
];

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('arcadiatouristhome@gmail.com');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [rooms, setRooms] = useState<Room[]>(initialRooms);
  const [showRegister, setShowRegister] = useState(false);

  const isOwnerPortal =
    window.location.pathname.replace(/\/+$/, '') === '/owner-portal';

  useEffect(() => {
    let unsubscribe = () => {};

    authPersistence
      .then(() => {
        unsubscribe = onAuthStateChanged(auth, (currentUser) => {
          setUser(currentUser);
          setLoading(false);
        });
      })
      .catch((error) => {
        console.error('Authentication setup error:', error);
        setLoginError('Authentication setup failed: ' + error.message);
        setLoading(false);
      });

    return () => unsubscribe();
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError('');

    try {
      await authPersistence;

      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (error) {
      console.error('Firebase login error:', error);

      const firebaseError = error as {
        code?: string;
        message?: string;
      };

      const errorCode = firebaseError.code || 'unknown';
      let explanation = firebaseError.message || 'Unknown error';

      switch (errorCode) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
          explanation = 'Email or password is incorrect.';
          break;

        case 'auth/unauthorized-domain':
          explanation = 'This website domain is not authorised in Firebase.';
          break;

        case 'auth/operation-not-allowed':
          explanation = 'Email and Password sign-in is not enabled.';
          break;

        case 'auth/network-request-failed':
          explanation = 'Network connection failed.';
          break;

        case 'auth/too-many-requests':
          explanation = 'Too many login attempts. Please wait.';
          break;

        case 'auth/invalid-api-key':
          explanation = 'The Firebase API key is incorrect.';
          break;
      }

      setLoginError(`${errorCode}: ${explanation}`);
    }
  }

  async function handleLogout() {
    await signOut(auth);
    setShowRegister(false);
  }

  function toggleRoom(roomNumber: number) {
    setRooms((previousRooms) =>
      previousRooms.map((room) =>
        room.number === roomNumber
          ? { ...room, occupied: !room.occupied }
          : room
      )
    );
  }

  const occupiedCount = rooms.filter((room) => room.occupied).length;
  const vacantCount = rooms.length - occupiedCount;

  // Separate manager page
  if (isOwnerPortal) {
    return <OwnerPortal />;
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <h2>ARCADIA HOTEL</h2>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={handleLogin}>
          <h1>ARCADIA HOTEL</h1>
          <p className="login-subtitle">Hotel Management System</p>

          <label>Email Address</label>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your ARCADIA password"
            required
          />

          {loginError && (
            <p className="login-error">{loginError}</p>
          )}

          <button type="submit" className="login-button">
            LOGIN
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="top-header">
        <div>
          <h1>ARCADIA HOTEL</h1>
          <p>Hotel Management System</p>
        </div>

        <button className="logout-button" onClick={handleLogout}>
          LOGOUT
        </button>
      </header>

      <nav className="main-navigation">
        <button
          className={!showRegister ? 'nav-button active' : 'nav-button'}
          onClick={() => setShowRegister(false)}
        >
          ROOM DASHBOARD
        </button>

        <button
          className={showRegister ? 'nav-button active' : 'nav-button'}
          onClick={() => setShowRegister(true)}
        >
          GUEST REGISTER
        </button>
      </nav>

      {showRegister ? (
        <GuestRegister />
      ) : (
        <main className="dashboard">
          <h2>ROOM DASHBOARD</h2>

          <section className="summary-cards">
            <div className="summary-card total-card">
              <span>Total Rooms</span>
              <strong>{rooms.length}</strong>
            </div>

            <div className="summary-card vacant-card">
              <span>Vacant Rooms</span>
              <strong>{vacantCount}</strong>
            </div>

            <div className="summary-card occupied-card">
              <span>Occupied Rooms</span>
              <strong>{occupiedCount}</strong>
            </div>
          </section>

          <section className="room-section">
            <h3>NON-AC ROOMS</h3>
            <div className="room-grid">
              {rooms
                .filter(room => room.type === 'Non-AC')
                .map(room => (
                  <button
                    key={room.number}
                    className={`room-tile ${room.occupied ? 'occupied' : 'vacant'}`}
                    onClick={() => toggleRoom(room.number)}
                  >
                    {room.number}
                  </button>
                ))}
            </div>
          </section>

          <section className="room-section">
            <h3>AC ROOMS</h3>
            <div className="room-grid">
              {rooms
                .filter(room => room.type === 'AC')
                .map(room => (
                  <button
                    key={room.number}
                    className={`room-tile ${room.occupied ? 'occupied' : 'vacant'}`}
                    onClick={() => toggleRoom(room.number)}
                  >
                    {room.number}
                  </button>
                ))}
            </div>
          </section>

          <p className="room-instruction">
            Tap a room once to mark it occupied. Tap again to mark it vacant.
          </p>
        </main>
      )}
    </div>
  );
}

export default App;
