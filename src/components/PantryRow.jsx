import React from 'react';
import {formatDate,getExpirationStatus} from '../utils/expirationUtils';

function itemEmoji(item={}) {
  const text=`${item.product||''} ${item.category||''}`.toLowerCase();
  if(text.includes('milk')||text.includes('dairy')) return '🥛';
  if(text.includes('tea')||text.includes('drink')||text.includes('beverage')||text.includes('water')) return '🥤';
  if(text.includes('bread')||text.includes('bak')) return '🍞';
  if(text.includes('peanut')||text.includes('nut')||text.includes('spread')) return '🥜';
  if(text.includes('cereal')) return '🥣';
  if(text.includes('chip')||text.includes('snack')||text.includes('pretzel')) return '🥨';
  if(text.includes('ice cream')||text.includes('frozen')) return '🍨';
  if(text.includes('fruit')||text.includes('produce')) return '🍎';
  if(text.includes('meat')) return '🥩';
  if(text.includes('soup')||text.includes('canned')) return '🥫';
  return '🫙';
}

export default function PantryRow({item,onEdit,onUsed,onFinish,onDelete,busy}) {
  const status=getExpirationStatus(item.date);
  const archived=Boolean(item.used);
  const label=archived?'Archived':status.label;
  const statusClass=archived?'archived':status.className;
  return <article className={`pantry-row ${statusClass}`}>
    <div className="pantry-row-main">
<div className="pantry-row-thumb" aria-hidden="true">
  {typeof item.image === 'string' && item.image
    ? (
      <img
        src={item.image}
        alt=""
        loading="lazy"
      />
    )
    : itemEmoji(item)}
</div>      <div className="pantry-row-copy">
        <div className="pantry-row-title-line">
          <h3>{item.product}</h3>
          <span className={`row-status ${statusClass}`}>{label}</span>
        </div>
        <div className="pantry-row-date"><span aria-hidden="true">▣</span>{item.dateLabel || 'Expiration'} · {formatDate(item.date)}{!archived && Number.isInteger(status.days) && status.days >= 0 && (
  <span className="pantry-days-left">
    {status.days === 0 ? 'Date today' : `${status.days}d left`}
  </span>
)}</div>
        <div className="pantry-row-meta"><span>{item.category || 'Other'}</span><span>•</span><span>{item.location || 'Pantry'}</span></div>
      </div>
      <div className="pantry-row-qty" aria-label={`Quantity ${item.quantity || 1}`}><strong>{item.quantity || 1}</strong><small>qty</small></div>
    </div>
    <div className="pantry-row-actions">
      <button type="button" disabled={busy} onClick={()=>onEdit(item)}>Edit</button>
      {!archived && <button type="button" disabled={busy} onClick={()=>onUsed(item.id)}>{busy?'Updating…':'Use 1'}</button>}
      {!archived && Number(item.quantity)>1 && <button type="button" disabled={busy} onClick={()=>onFinish(item.id)}>Use all</button>}
      <button type="button" className="row-delete" disabled={busy} onClick={()=>onDelete(item.id)}>Delete</button>
    </div>
  </article>;
}
