import React from 'react';
import PantryRow from './PantryRow';
import {getExpirationStatus} from '../utils/expirationUtils';

export default function PantryCompactList({items,search,locationFilter,statusFilter,onDelete,onUsed,onFinish,busyId,onEdit}) {
  const q=search.trim().toLowerCase();
  const filtered=items.filter(item=>{
    const status=getExpirationStatus(item.date);
    const matchesSearch=!q || (item.product||'').toLowerCase().includes(q) || (item.category||'').toLowerCase().includes(q);
    const matchesLocation=locationFilter==='All' || item.location===locationFilter;
    const matchesStatus=item.used || statusFilter==='All' || status.label===statusFilter;
    return matchesSearch && matchesLocation && matchesStatus;
  });
  if(!items.length) return <div className="mobile-empty"><div>🛒</div><h3>No items here yet</h3><p>Scan or add a grocery to get started.</p></div>;
  if(!filtered.length) return <div className="mobile-empty"><div>⌕</div><h3>No matches</h3><p>Try a different search or filter.</p></div>;
  return <div className="pantry-compact-list">{filtered.map(item=><PantryRow key={item.id} item={item} onDelete={onDelete} onUsed={onUsed} onFinish={onFinish} busy={busyId===item.id} onEdit={onEdit}/>)}</div>;
}
