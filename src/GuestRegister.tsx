
import { useState } from 'react';
import type { FormEvent } from 'react';

import {
  collection,
  doc,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';

import { auth, db } from './firebase';
import './GuestRegister.css';

const SHEETS_URL =
  'https://script.google.com/macros/s/AKfycbyYfaaWfj0yLjN2leWIGz0rzlP9h5vf4fiIet6iV3uYfMGyYwWGeGOl6xn8rAyudfcMEg/exec';

const DRIVE_URL =
  'https://script.google.com/macros/s/AKfycbyRQaT17K5k6YQzhp6hWL0U3_ZDLC8mp8nV1F6mhFfj9w_tLkoDIQ-G2AYPRW0XSO1sKQ/exec';

const MAX_FILE_SIZE = 8 * 1024 * 1024;

function getIndiaDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function getIndiaDateKey() {
  return getIndiaDate().replace(/-/g, '');
}

function getLocalDateTime() {
  const now = new Date();
  const offset = now.getTimezoneOffset();

  return new Date(now.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 16);
}

// Submit a form to Google Apps Script through a hidden iframe.
function submitToAppsScript(url: string, payload: object): Promise<void> {
  return new Promise((resolve, reject) => {
    const frameName = `arcadia_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2)}`;

    const iframe = document.createElement('iframe');
    iframe.name = frameName;
    iframe.src = 'about:blank';
    iframe.style.display = 'none';

    let completed = false;

    const timeout = window.setTimeout(() => {
      if (!completed) {
        completed = true;
        iframe.remove();
        form.remove();
        reject(new Error('Google Apps Script request timed out.'));
      }
    }, 60000);

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;
    form.target = frameName;
    form.enctype = 'application/x-www-form-urlencoded';
    form.style.display = 'none';

    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'payload';
    input.value = JSON.stringify(payload);

    form.appendChild(input);

    iframe.onload = () => {
      // The first load is the initial blank iframe.
      iframe.onload = () => {
        if (completed) return;

        completed = true;
        window.clearTimeout(timeout);

        form.remove();
        iframe.remove();

        resolve();
      };

      document.body.appendChild(form);
      form.submit();
    };

    document.body.appendChild(iframe);
  });
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };

    reader.onerror = () => {
      reject(new Error('Could not read the selected file.'));
    };

    reader.readAsDataURL(file);
  });
}

function validateFile(file: File | null, side: string) {
  if (!file) return;

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'application/pdf'
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error(
      `${side}: Only JPG, PNG and PDF files are allowed.`
    );
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    throw new Error(
      `${side}: File must be smaller than 8 MB.`
    );
  }
}

function GuestRegister() {
  const [visitDate, setVisitDate] = useState(getIndiaDate());
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [idType, setIdType] = useState('Aadhaar Card');

  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);

  const [checkIn, setCheckIn] = useState(getLocalDateTime());
  const [checkOut, setCheckOut] = useState('');
  const [numberOfGuests, setNumberOfGuests] = useState('1');
  const [roomNumber, setRoomNumber] = useState('101');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] =
    useState<'success' | 'error'>('success');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setMessageType('error');
      setMessage('Please log in before registering a guest.');
      return;
    }

    if (Number(numberOfGuests) < 1) {
      setMessageType('error');
      setMessage('Number of guests must be at least 1.');
      return;
    }

    if (
      !checkIn ||
      !checkOut ||
      new Date(checkOut) <= new Date(checkIn)
    ) {
      setMessageType('error');
      setMessage('Check-out must be later than check-in.');
      return;
    }

    try {
      validateFile(idFront, 'Front ID');
      validateFile(idBack, 'Back ID');
    } catch (error) {
      setMessageType('error');
      setMessage(
        error instanceof Error ? error.message : 'Invalid file.'
      );
      return;
    }

    setSaving(true);
    setMessage('');

    let serialNumber = '';

    try {
      const indiaDateKey = getIndiaDateKey();

      const counterRef = doc(
        db,
        'counters',
        `guest-${indiaDateKey}`
      );

      const guestRef = doc(collection(db, 'guests'));

      serialNumber = await runTransaction(
        db,
        async (transaction) => {
          const counterSnapshot = await transaction.get(counterRef);

          const previousCount = counterSnapshot.exists()
            ? Number(counterSnapshot.data().count || 0)
            : 0;

          const nextCount = previousCount + 1;

          const newSerial =
            `${indiaDateKey}-${String(nextCount).padStart(3, '0')}`;

          transaction.set(counterRef, {
            count: nextCount,
            date: indiaDateKey,
            updatedAt: serverTimestamp()
          });

          transaction.set(guestRef, {
            serialNumber: newSerial,
            serialDate: indiaDateKey,
            visitDate,
            name: name.trim(),
            address: address.trim(),
            idType,
            idFrontFileName: idFront?.name || '',
            idBackFileName: idBack?.name || '',
            idFrontFileId: '',
            idBackFileId: '',
            checkIn,
            checkOut,
            numberOfGuests: Number(numberOfGuests),
            roomNumber,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
          });

          return newSerial;
        }
      );

      setMessageType('success');
      setMessage(
        `Guest saved in Firebase. Serial number: ${serialNumber}`
      );

      // Send the guest record to Google Sheets first.
      const idToken = await currentUser.getIdToken();

      const sheetsPayload = {
        idToken,
        serialNumber,
        visitDate,
        name: name.trim(),
        address: address.trim(),
        idType,
        idDocumentReference: '',
        checkIn,
        checkOut,
        numberOfGuests: Number(numberOfGuests),
        roomNumber
      };

      await submitToAppsScript(SHEETS_URL, sheetsPayload);

      // Upload each selected ID document to Google Drive.
      const uploadedReferences: string[] = [];

      async function uploadDocument(
        file: File | null,
        side: 'front' | 'back'
      ) {
        if (!file) return;

        setMessage(
          `Uploading ${side} ID photograph to Google Drive...`
        );

        const base64 = await readFileAsDataURL(file);

        const drivePayload = {
          idToken,
          serialNumber,
          side,
          fileName: file.name,
          mimeType: file.type,
          base64
        };

        await submitToAppsScript(DRIVE_URL, drivePayload);

        uploadedReferences.push(
          `${side.toUpperCase()}: ${file.name}`
        );
      }

      await uploadDocument(idFront, 'front');
      await uploadDocument(idBack, 'back');

      if (uploadedReferences.length > 0) {
        setMessage(
          `Guest saved. ID upload requests submitted for ${uploadedReferences.length} document(s). Check the Google Drive folder and Sheets references. Serial number: ${serialNumber}`
        );
      } else {
        setMessage(
          `Guest saved and Google Sheets submission sent. No ID photographs were selected. Serial number: ${serialNumber}`
        );
      }

      // Reset form after submissions.
      setName('');
      setAddress('');
      setIdFront(null);
      setIdBack(null);
      setNumberOfGuests('1');
      setVisitDate(getIndiaDate());
      setCheckIn(getLocalDateTime());
      setCheckOut('');
      setRoomNumber('101');

    } catch (error) {
      console.error('Guest registration error:', error);

      setMessageType('error');

      setMessage(
        serialNumber
          ? `Guest ${serialNumber} was saved in Firebase, but a Google Sheets or Drive submission may have failed. Check the Apps Script Executions before retrying. Error: ${error instanceof Error ? error.message : 'Unknown error'}`
          : `Could not save guest details. Error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="guest-register">
      <h2>GUEST REGISTER</h2>

      <p className="guest-subtitle">
        ARCADIA HOTEL — Guest Information
      </p>

      <form onSubmit={handleSubmit}>
        <section className="form-section">
          <h3>Guest Information</h3>

          <label>Date of Visit</label>
          <input
            type="date"
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
            required
          />

          <label>Guest Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter guest name"
            required
          />

          <label>Address</label>
          <textarea
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Enter full address"
            required
          />

          <label>Number of Guests</label>
          <input
            type="number"
            min="1"
            value={numberOfGuests}
            onChange={(e) => setNumberOfGuests(e.target.value)}
            required
          />
        </section>

        <section className="form-section">
          <h3>Identity Details</h3>

          <label>ID Card Type</label>
          <select
            value={idType}
            onChange={(e) => setIdType(e.target.value)}
          >
            <option>Aadhaar Card</option>
            <option>Passport</option>
            <option>Driving Licence</option>
            <option>Voter ID</option>
            <option>Other</option>
          </select>

          <label>ID Card Front Photograph / File</label>
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            capture="environment"
            onChange={(e) =>
              setIdFront(e.target.files?.[0] || null)
            }
          />

          {idFront && <p>Selected: {idFront.name}</p>}

          <label>ID Card Back Photograph / File</label>
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            capture="environment"
            onChange={(e) =>
              setIdBack(e.target.files?.[0] || null)
            }
          />

          {idBack && <p>Selected: {idBack.name}</p>}
        </section>

        <section className="form-section">
          <h3>Room and Stay Details</h3>

          <label>Room Number</label>
          <select
            value={roomNumber}
            onChange={(e) => setRoomNumber(e.target.value)}
          >
            {[
              '101', '102', '103', '104', '105', '106',
              '107', '108', '109', '110', '111'
            ].map((room) => (
              <option key={room} value={room}>
                Room {room}
              </option>
            ))}
          </select>

          <label>Check-in Date and Time</label>
          <input
            type="datetime-local"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            required
          />

          <label>Check-out Date and Time</label>
          <input
            type="datetime-local"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            required
          />
        </section>

        {message && (
          <p className={`register-message ${messageType}`}>
            {message}
          </p>
        )}

        <button
          type="submit"
          className="save-guest-button"
          disabled={saving}
        >
          {saving ? 'SAVING / UPLOADING...' : 'SAVE GUEST DETAILS'}
        </button>
      </form>
    </main>
  );
}

export default GuestRegister;
