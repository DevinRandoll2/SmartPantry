import {createHash, randomUUID} from 'node:crypto';
import {FieldPath} from 'firebase-admin/firestore';
export const deviceId = endpoint => createHash('sha256').update(endpoint).digest('hex');
export function pushRepository(db) {
  const devices = db.collection('smartpantryPushDevices');
  const state = db.collection('smartpantryPushState').doc('dispatcher');
  return {
    async getDevice(id) { const snapshot=await devices.doc(id).get(); return snapshot.exists ? {id,...snapshot.data()} : null; },
    async register(uid, subscription, timeZone, at) {
      const id=deviceId(subscription.endpoint), ref=devices.doc(id);
      const existing=await ref.get();
      if (!existing.exists) {
        const owned=await devices.where('uid','==',uid).limit(10).get();
        if (owned.size >= 10) throw Object.assign(new Error('This account already has 10 notification devices. Turn reminders off on an unused device first.'),{status:409});
      }
      await db.runTransaction(async tx => {
        const snapshot=await tx.get(ref);
        if (snapshot.exists && snapshot.data().uid !== uid) throw Object.assign(new Error('Turn off notifications for the previous account on this device first.'),{status:409});
        tx.set(ref,{uid, subscription, timeZone, updatedAt:at,
          ...(!snapshot.exists ? {createdAt:at,lastSentDate:null,leaseUntil:0} : {})},{merge:true});
      });
      return id;
    },
    async remove(id, uid) {
      await db.runTransaction(async tx => {
        const snapshot=await tx.get(devices.doc(id));
        if (snapshot.exists && snapshot.data().uid === uid) tx.delete(snapshot.ref);
      });
    },
    async claimTest(id, uid, at) {
      return db.runTransaction(async tx => {
        const snapshot=await tx.get(devices.doc(id));
        if (!snapshot.exists || snapshot.data().uid !== uid) return false;
        if (snapshot.data().lastTestAt && at-snapshot.data().lastTestAt < 60000) return false;
        tx.update(snapshot.ref,{lastTestAt:at}); return true;
      });
    },
    async getCursor() { const snapshot=await state.get(); return snapshot.data()?.cursor || null; },
    async setCursor(cursor) { await state.set({cursor,updatedAt:Date.now()},{merge:true}); },
    async listDevices(cursor, limit) {
      let query=devices.orderBy(FieldPath.documentId()).limit(limit);
      if (cursor) query=query.startAfter(cursor);
      const snapshot=await query.get();
      return snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
    },
    async items(uid) {
      const snapshot=await db.collection('users').doc(uid).collection('items').get();
      return snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));
    },
    async claim(device, day, at) {
      const token=randomUUID();
      return db.runTransaction(async tx => {
        const snapshot=await tx.get(devices.doc(device.id)), current=snapshot.data();
        if (!current || current.uid!==device.uid || current.lastSentDate===day || current.leaseUntil>at) return null;
        tx.update(snapshot.ref,{leaseUntil:at+120000,leaseToken:token}); return token;
      });
    },
    async finish(device, token, day) {
      await db.runTransaction(async tx => {
        const snapshot=await tx.get(devices.doc(device.id)), current=snapshot.data();
        if (current?.uid===device.uid && current.leaseToken===token)
          tx.update(snapshot.ref,{leaseUntil:0,leaseToken:null,...(day ? {lastSentDate:day} : {})});
      });
    }
  };
}
