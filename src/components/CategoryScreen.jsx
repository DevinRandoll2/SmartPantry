import React,{useMemo} from 'react';

const emojiFor=(category='')=>{
  const c=category.toLowerCase();
  if(c.includes('dairy')) return '🥛';
  if(c.includes('drink')||c.includes('beverage')||c.includes('tea')) return '🥤';
  if(c.includes('snack')) return '🍿';
  if(c.includes('bread')||c.includes('bak')) return '🍞';
  if(c.includes('fruit')||c.includes('produce')) return '🍎';
  if(c.includes('meat')) return '🥩';
  if(c.includes('frozen')) return '🧊';
  if(c.includes('spread')) return '🥜';
  return '🥫';
};

export default function CategoryScreen({items,onOpenCategory}) {
  const categories=useMemo(()=>{
    const map=new Map();
    items.forEach(item=>{
      const name=(item.category||'Other').trim()||'Other';
      map.set(name,(map.get(name)||0)+1);
    });
    return [...map.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  },[items]);
  return <section className="mobile-screen categories-screen">
    <div className="screen-intro"><h2>Category List</h2><p>Browse your active groceries by type.</p></div>
    {!categories.length ? <div className="mobile-empty"><div>▣</div><h3>No categories yet</h3><p>Add a grocery and SmartPantry will organize it here.</p></div> :
      <div className="category-list">{categories.map(([name,count])=><button type="button" key={name} className="category-row" onClick={()=>onOpenCategory(name)}>
        <span className="category-emoji" aria-hidden="true">{emojiFor(name)}</span>
        <span className="category-copy"><strong>{name}</strong><small>{count} {count===1?'item':'items'}</small></span>
        <span className="category-arrow" aria-hidden="true">›</span>
      </button>)}</div>}
  </section>;
}
