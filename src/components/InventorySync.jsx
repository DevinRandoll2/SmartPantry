import React, {useState} from 'react';
import {firebaseConfigured} from '../services/firestoreInventory';

// Home-screen inventory status: where groceries are saved and whether sync is working.
export default function InventorySync({user, cloudStatus, cloudError, importCount, onImport, onOpenProfile}) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const importItems = async () => {
    setBusy(true);setMessage('');
    try {const n=await onImport();setMessage(`${n} local ${n===1?'item':'items'} imported into your account.`);}
    catch(error){setMessage(`Import failed: ${error.message}`);}
    finally {setBusy(false);}
  };
  const status = !firebaseConfigured ? 'Local mode — inventory saved on this device.' :
    user ? (cloudStatus === 'synced' ? 'Firebase Firestore connected — inventory syncs across your devices.' : `Sync status: ${cloudStatus}`) :
      'Guest mode — inventory saved only on this device.';
  return <section className="account-panel inventory-panel" aria-label="Inventory storage and sync">
    <div className="account-heading">
      <div><strong>☁ Inventory</strong><p>{status}</p></div>
      {firebaseConfigured && !user && <button type="button" className="secondary-button" onClick={onOpenProfile}>Sign in on Profile</button>}
    </div>
    {cloudError && <p className="account-error" role="alert">Cloud sync problem: {cloudError}. Your on-device copy remains available when signed out.</p>}
    {firebaseConfigured && user && cloudStatus === 'synced' && importCount > 0 &&
      <div className="account-import"><span>{importCount} saved local {importCount===1?'item is':'items are'} not in this cloud account.</span>
        <button type="button" className="secondary-button" disabled={busy} onClick={importItems}>Import local groceries</button>
      </div>}
    {message && <p role="status" className="account-message">{message}</p>}
  </section>;
}
