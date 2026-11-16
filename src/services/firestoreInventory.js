/**
 * Optional account-scoped cloud inventory. No Firebase admin credentials are shipped
 * to the browser. All access MUST be protected by the supplied Firestore rules.
 * No package photos are uploaded to Firestore; photos stay in this device's cache.
 * M18's household demo uses ONE account with separate device nicknames.
 * For a public product use invite-based, separately authenticated household membership.
 */
const firebaseEnv = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const firebaseConfigured = Object.values(firebaseEnv).every(x => typeof x === 'string' && x.trim());
let clientPromise;

export function getFirebaseClient() {
  if (!firebaseConfigured) return Promise.reject(new Error('Firebase is not configured. See the Database and accounts section in README.md.'));
  if (!clientPromise) {
    clientPromise = Promise.all([
      import('firebase/app'), import('firebase/auth'), import('firebase/firestore')
    ]).then(([app, authSdk, storeSdk]) => {
      const firebaseApp = app.getApps().length ? app.getApp() : app.initializeApp(firebaseEnv);
      return {
        auth: authSdk.getAuth(firebaseApp),
        db: storeSdk.getFirestore(firebaseApp),
        authSdk, storeSdk
      };
    }).catch(error => { clientPromise = undefined; throw error; });
  }
  return clientPromise;
}

export function normalizeCloudItem(item) {
  const safe = item && typeof item === 'object' ? item : {};
  const clean = {
    id: String(safe.id || ''),
    product: String(safe.product || '').slice(0, 200),
    date: String(safe.date || '').slice(0, 24),
    dateLabel: String(safe.dateLabel || 'Not specified').slice(0, 60),
    category: String(safe.category || 'Other').slice(0, 80),
    location: String(safe.location || 'Pantry').slice(0, 40),
    quantity: Math.max(1, Math.min(9999, Math.round(Number(safe.quantity) || 1))),
    barcode: String(safe.barcode || '').slice(0, 80),
    used: Boolean(safe.used),
    updatedBy: String(safe.updatedBy || '').slice(0, 32),
    createdAt: String(safe.createdAt || new Date().toISOString()),
    updatedAt: new Date().toISOString(),
    recognitionSource: String(safe.recognitionSource || '').slice(0, 120),
    reminderDays: Math.min(30, Math.max(0, Number(safe.reminderDays) || 0))
  };
  if (safe.usedAt) clean.usedAt = String(safe.usedAt);
  if (safe.usedBy) clean.usedBy = String(safe.usedBy).slice(0, 32);
  // image, dateImage, source OCR, and private image data are deliberately excluded.
  return clean;
}

export function cloudItemsWithLocalPreviews(cloudItems, localItems) {
  const images = new Map((localItems || []).map(item => [item.id, {image:item.image, dateImage:item.dateImage}]));
  return (cloudItems || []).map(item => {
    const cached = images.get(item.id);
    return cached ? {...item, image:cached.image || null, dateImage:cached.dateImage || null} : item;
  });
}

export function newItemsToImport(localItems, cloudItems) {
  const cloudIds = new Set((cloudItems || []).map(item => item.id));
  return (localItems || []).filter(item => item?.id && !cloudIds.has(item.id));
}

export async function createAccount(email, password) {
  const {auth, authSdk} = await getFirebaseClient();
  return authSdk.createUserWithEmailAndPassword(auth, email, password);
}
export async function signInAccount(email, password) {
  const {auth, authSdk} = await getFirebaseClient();
  return authSdk.signInWithEmailAndPassword(auth, email, password);
}
export async function signOutAccount() {
  const {auth, authSdk} = await getFirebaseClient();
  const {isNativeApp,disableDeviceReminders}=await import('./reminders');
  if (await isNativeApp()) {
    await disableDeviceReminders();
    localStorage.removeItem('smartpantry_reminders_enabled');
  } else {
    const {disableWebReminders}=await import('./webPush');
    await disableWebReminders();
  }
  return authSdk.signOut(auth);
}
export async function resetAccountPassword(email) {
  const {auth, authSdk} = await getFirebaseClient();
  return authSdk.sendPasswordResetEmail(auth, email);
}

// Used for clear attribution when several trusted people share a demo account.
export function cleanMemberName(value) {
  return String(value || '').trim().replace(/\s+/g,' ').slice(0, 32) || 'Household member';
}
export function useOneUnit(item, at = new Date().toISOString(), member = '') {
  if (!item || item.used) throw new Error('This item is already finished.');
  const count = Number(item.quantity);
  if (!Number.isInteger(count) || count < 1) throw new Error('The saved quantity is invalid. Edit the item first.');
  const allUsed = count === 1;
  return {...item, quantity:allUsed ? 1 : count-1,
    used:allUsed, updatedAt:at, updatedBy:cleanMemberName(member),
    ...(allUsed ? {usedAt:at,usedBy:cleanMemberName(member)} : {})};
}
export function makeHouseholdActivity({action,item,member,at=new Date().toISOString(),count=1,remaining=0}) {
  return {action, itemId:String(item?.id||'').slice(0,128),
    product:String(item?.product||'Grocery item').slice(0,200),
    member:cleanMemberName(member), at,
    count:Math.max(0, Math.min(9999, Math.round(Number(count)||0))),
    remaining:Math.max(0, Math.min(9999, Math.round(Number(remaining)||0)))};
}
function activityRef(storeSdk,db,uid) {
  return storeSdk.doc(storeSdk.collection(db,'users',uid,'activity'));
}
export async function saveCloudItem(uid, item, member='', action='edited') {
  if (!uid || !item?.id) throw new Error('Sign in before syncing grocery items.');
  const {db,storeSdk} = await getFirebaseClient();
  const clean = normalizeCloudItem({...item,updatedBy:cleanMemberName(member)});
  const batch=storeSdk.writeBatch(db);
  batch.set(storeSdk.doc(db,'users',uid,'items',String(item.id)),clean);
  batch.set(activityRef(storeSdk,db,uid),makeHouseholdActivity({action,item:clean,member,
    count:clean.quantity,remaining:clean.used?0:clean.quantity}));
  await batch.commit();
}
export async function removeCloudItem(uid, id, item, member='') {
  if (!uid || !id) throw new Error('Sign in before syncing grocery items.');
  const {db,storeSdk} = await getFirebaseClient();
  const batch=storeSdk.writeBatch(db);
  batch.delete(storeSdk.doc(db,'users',uid,'items',String(id)));
  batch.set(activityRef(storeSdk,db,uid),makeHouseholdActivity({action:'deleted',item,member}));
  await batch.commit();
}
// Firestore transactions are used for consumption to avoid lost updates when
// two phones use the same grocery concurrently.
export async function consumeCloudItem(uid,id,member='',all=false) {
  if (!uid || !id) throw new Error('Sign in before using a grocery.');
  const {db,storeSdk}=await getFirebaseClient();
  const ref=storeSdk.doc(db,'users',uid,'items',String(id));
  const logRef=activityRef(storeSdk,db,uid);
  await storeSdk.runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists()) throw new Error('This grocery was removed on another device.');
    const current=snapshot.data();
    if(current.used) throw new Error('This grocery was already marked used on another device.');
    const at=new Date().toISOString();
    const newItem=all ? {...current,used:true,updatedAt:at,updatedBy:cleanMemberName(member),
      usedAt:at,usedBy:cleanMemberName(member)} : useOneUnit(current,at,member);
    tx.update(ref,{quantity:newItem.quantity,used:newItem.used,updatedAt:newItem.updatedAt,
      updatedBy:newItem.updatedBy,...(newItem.used ? {usedAt:at,usedBy:cleanMemberName(member)}:{})});
    tx.set(logRef,makeHouseholdActivity({action:all?'finished':(newItem.used?'finished':'used_one'),
      item:{...current,id},member,count:all?current.quantity:1,
      remaining:newItem.used?0:newItem.quantity,at}));
  });
}
export async function importLocalToCloud(uid, localItems, cloudItems) {
  const missing = newItemsToImport(localItems, cloudItems);
  if (!uid) throw new Error('Sign in before importing your saved groceries.');
  const {db, storeSdk} = await getFirebaseClient();
  for (let i = 0; i < missing.length; i += 200) {
    const batch = storeSdk.writeBatch(db);
    for (const item of missing.slice(i, i+200)) {
      batch.set(storeSdk.doc(db,'users',uid,'items',String(item.id)), normalizeCloudItem(item));
    }
    await batch.commit();
  }
  return missing.length;
}
