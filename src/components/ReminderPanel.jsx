import React,{useEffect,useState} from 'react';
import {isNativeApp,enableDeviceNotifications,syncDeviceReminders,sendTestReminder,disableDeviceReminders} from '../services/reminders';
import {prepareWebReminders,enableWebReminders,disableWebReminders,testWebReminder} from '../services/webPush';
import {localClock,calendarDaysUntil,reminderText} from '../../shared/reminderPlan.mjs';

function SetupChecks({setup,uid}) {
  if (!setup) return null;
  const checks=[
    {label:'Signed in to SmartPantry',state:uid?'ok':'wait'},
    {label:'Secure HTTPS connection',state:setup.secure?'ok':'bad'},
    ...(setup.ios ? [{label:'Opened from the iPhone/iPad Home Screen',state:setup.installed?'ok':'bad'}] : []),
    {label:'Notification server configured',state:setup.serverConfigured===true?'ok':setup.serverConfigured===false?'bad':'wait'},
    {label:'Service worker ready',state:setup.serviceWorkerReady?'ok':setup.supported===false?'wait':'wait'},
    {label:'Phone notification permission',state:setup.permission==='granted'?'ok':setup.permission==='denied'?'bad':'wait'},
    {label:'This device registered for reminders',state:setup.enabled?'ok':'wait'}
  ];
  return <div className="notification-checks" aria-label="Notification setup status">
    <div className="notification-check-title">Device setup · {setup.platform || 'Browser'}</div>
    {checks.map(check=><div className={`notification-check ${check.state}`} key={check.label}>
      <span aria-hidden="true">{check.state==='ok'?'✓':check.state==='bad'?'!':'○'}</span>{check.label}
    </div>)}
  </div>;
}

export default function ReminderPanel({user,cloudStatus,inventory}) {
  const [native,setNative]=useState(null);
  const [nativeEnabled,setNativeEnabled]=useState(()=>localStorage.getItem('smartpantry_reminders_enabled')==='yes');
  const [setup,setSetup]=useState(null),[feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const uid=user?.uid;
  useEffect(()=>{setNativeEnabled(localStorage.getItem('smartpantry_reminders_enabled')==='yes');},[uid]);
  useEffect(()=>{let alive=true;isNativeApp().then(value=>{if(alive)setNative(value);});return()=>{alive=false;};},[]);
  useEffect(()=>{
    if (native!==false) return;
    let alive=true;setSetup(null);setFeedback('');
    prepareWebReminders(uid).then(value=>{if(alive)setSetup(value);}).catch(error=>{if(alive)setFeedback(error.message);});
    return()=>{alive=false;};
  },[native,uid,reload]);
  useEffect(()=>{
    if (!native || !nativeEnabled || localStorage.getItem('smartpantry_reminders_enabled')!=='yes' || cloudStatus==='loading' || cloudStatus==='error') return;
    let alive=true;
    syncDeviceReminders(inventory).then(result=>{
      if(!alive)return;
      if(result.enabled===false){localStorage.removeItem('smartpantry_reminders_enabled');setNativeEnabled(false);setFeedback('Notification permission is off. Enable it in your phone settings.');}
      else setFeedback(`${result.count} upcoming phone reminders scheduled.`);
    })
      .catch(error=>{if(alive)setFeedback(`Could not schedule reminders: ${error.message}`);});
    return()=>{alive=false;};
  },[native,nativeEnabled,inventory,cloudStatus]);
  const enable=async()=>{
    if(busy)return;setBusy(true);setFeedback('');
    try {
      if(native) {
        const result=await enableDeviceNotifications();setFeedback(result.message);
        if(result.enabled){localStorage.setItem('smartpantry_reminders_enabled','yes');setNativeEnabled(true);}
      } else {
        const enabled=await enableWebReminders(setup);setSetup(enabled);
        setFeedback('Reminders enabled on this device. Use “Send test notification” to verify lock-screen delivery.');
      }
    } catch(error){setFeedback(error.message);} finally{setBusy(false);}
  };
  const disable=async()=>{
    setBusy(true);setFeedback('');
    try {
      if(native){await disableDeviceReminders();localStorage.removeItem('smartpantry_reminders_enabled');setNativeEnabled(false);}
      else {await disableWebReminders();setSetup(current=>({...current,subscription:null,enabled:false,permission:Notification.permission}));}
      setFeedback('Phone reminders turned off on this device.');
    }catch(error){setFeedback(error.message);}finally{setBusy(false);}
  };
  const test=async()=>{
    setBusy(true);setFeedback('');
    try{setFeedback(native ? await sendTestReminder() : await testWebReminder(setup));}
    catch(error){setFeedback(error.message);}finally{setBusy(false);}
  };
  const enabled=native ? nativeEnabled : setup?.enabled;
  const today=localClock().date;
  const upcoming=inventory.filter(item=>!item.used && Number(item.quantity)>0)
    .map(item=>({item,days:calendarDaysUntil(item.date,today)}))
    .filter(({days})=>days!==null && days>=0 && days<=4).sort((a,b)=>a.days-b.days).slice(0,3);
  return <section className="reminder-banner" aria-label="Expiration reminders">
    <div className="reminder-copy"><strong>🔔 Expiration reminders</strong>
      <p>Automatic alerts are sent 4 days before, 1 day before, and on the printed date, beginning around 9 AM in this phone’s time zone.</p>
      <p>{enabled ? 'Notifications are enabled on this device, including when SmartPantry is closed.' :
        native===null ? 'Checking notification support…' : native ? 'Enable reminders on this phone.' :
        setup?.message || (setup?.ready ? 'Enable notifications on each household phone that should receive reminders.' : feedback ? '' : 'Checking notification setup…')}</p>
      {upcoming.length>0 && <ul className="reminder-preview">{upcoming.map(({item,days})=><li key={item.id}>{reminderText(item,days)}</li>)}</ul>}
      {native===false && <SetupChecks setup={setup} uid={uid}/>} 
    </div>
    <div className="reminder-actions">
      {!enabled && (native || (setup?.ready && !setup.blocked)) && <button type="button" className="secondary-button" disabled={busy} onClick={enable}>{busy?'Working…':'Enable reminders'}</button>}
      {enabled && <><button type="button" className="secondary-button" disabled={busy} onClick={test}>{native?'Test reminder (15 sec)':'Send test notification'}</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={disable}>Turn off</button></>}
      {native===false && !enabled && <button type="button" className="secondary-button" disabled={busy} onClick={()=>setReload(n=>n+1)}>Check again</button>}
    </div>
    {feedback && <small className="reminder-feedback" role="status">{feedback}</small>}
  </section>;
}
