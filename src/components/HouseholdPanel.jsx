import React from 'react';

const actionText = {
  added:'added', edited:'updated', used_one:'used one of',
  finished:'finished', deleted:'removed'
};
function timeLabel(iso) {
  const d=new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
}
export default function HouseholdPanel({user,status,memberName,onMemberNameChange,activities,error}) {
  return <section className="household-panel" aria-label="Household sharing and recent changes">
    <div className="household-head">
      <div><h2>🏠 Household pantry</h2>
        <p>Keep everyone up to date as groceries are added, used, or removed.</p></div>
      <span className="household-state">{user && status==='synced' ? '● Live syncing' : '● Local / offline'}</span>
    </div>
    <label className="member-field">Your name on this device
      <input type="text" value={memberName} maxLength={32} placeholder="e.g. Alex" onChange={event=>onMemberNameChange(event.target.value)} />
    </label>
    <p className="household-hint">For this capstone demo, all trusted household members sign into the <strong>same SmartPantry account</strong> on their own phones and choose a different name here. That account's inventory and activity feed are shared automatically. For public launch, use separate accounts and household invitations instead of sharing a password.</p>
    {user && status==='synced' ? <>
      <h3>Recent household activity</h3>
      {error && <p role="alert" className="account-error">Activity feed: {error}</p>}
      {activities.length ? <ul className="activity-list">
        {activities.map(event=><li key={event.id}>
          <div className="activity-dot" aria-hidden="true">{event.action==='used_one'||event.action==='finished'?'✓':event.action==='deleted'?'−':'+'}</div>
          <div><strong>{event.member || 'Household member'}</strong> {actionText[event.action] || 'changed'} <strong>{event.product}</strong>
            {event.action==='used_one' && <span> · {event.remaining} remaining</span>}
            {event.action==='finished' && <span> · none remaining</span>}
            <small>{timeLabel(event.at)}</small></div>
        </li>)}
      </ul> : <p className="household-empty">No changes logged yet. Try “Use 1” on a grocery.</p>}
    </> : <p className="household-empty">Sign in and connect to Firestore to see household changes on every phone.</p>}
  </section>;
}
