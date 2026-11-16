import React, {useState} from 'react';
import {
  firebaseConfigured, createAccount, signInAccount, signOutAccount,
  resetAccountPassword
} from '../services/firestoreInventory';

// Profile screen: who is signed in, plus sign in / create account / sign out.
export default function CloudAccount({user, cloudStatus}) {
  const [signup,setSignup] = useState(false);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);setMessage('');
    try {
      if (signup) await createAccount(email.trim(),password);
      else await signInAccount(email.trim(),password);
      setPassword('');setMessage('');
    } catch(error) {setMessage(error.message || 'Unable to sign in.');}
    finally {setBusy(false);}
  };
  return <section className="account-panel" aria-label="Profile and account">
    <div className="account-heading">
      <div><strong>👤 Profile</strong>
        <p>{!firebaseConfigured ? 'Local mode — Firebase is not configured, so there is no account to sign in to. Inventory is saved on this device.' :
          user ? 'You are signed in.' : 'You are not signed in. Sign in to sync your inventory across devices.'}</p>
      </div>
    </div>
    {firebaseConfigured && user && <div className="account-expanded">
      <p><strong>Email:</strong> {user.email || 'your account'}</p>
      <p><strong>Sync:</strong> {cloudStatus === 'synced' ? 'Firebase Firestore connected' : cloudStatus}</p>
      <p>Inventory records sync through Firebase Cloud Firestore and are private to your account. Photos stay on this device and are not uploaded to Firestore.</p>
      <button type="button" className="secondary-button" disabled={busy} onClick={async()=>{
        setBusy(true);try{await signOutAccount();setMessage('Signed out. Showing this device’s local inventory.');}
        catch(error){setMessage(error.message);}finally{setBusy(false);}}}>Sign out</button>
    </div>}
    {firebaseConfigured && !user && <form className="account-login" onSubmit={submit}>
      <p>{signup?'Create a private account to sync groceries between devices.':'Sign in to see your saved cloud groceries on another device.'}</p>
      <label>Email <input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
      <label>Password <input type="password" required minLength={6} autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} /></label>
      <div className="account-buttons">
        <button type="submit" className="primary-button" disabled={busy}>{busy?'Working…':signup?'Create account':'Sign in'}</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={()=>{setSignup(x=>!x);setMessage('');}}>{signup?'I already have an account':'Create an account'}</button>
        {!signup && <button type="button" className="account-link" disabled={busy} onClick={async()=>{
          if (!email.trim()) {setMessage('Enter your email to reset the password.');return;}
          try{await resetAccountPassword(email.trim());setMessage('If the account exists, a password reset email will be sent.');}
          catch(error){setMessage(error.message);}}}>Forgot password?</button>}
      </div>
    </form>}
    {message && <p role="status" className="account-message">{message}</p>}
  </section>;
}
