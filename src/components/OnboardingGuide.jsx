import React,{useState} from 'react';

export const ONBOARDING_STEPS = [
  {icon:'📷',title:'Photograph the front',body:'Take a clear picture of the product name. Avoid glare and keep the package label readable.'},
  {icon:'📅',title:'Capture the printed date',body:'If the date is not on the front, add a second photo showing the date and its Best By, Use By or Sell By wording.'},
  {icon:'✨',title:'Verify the smart scan',body:'Google Vision is used first, with local OCR as a fallback. Review the proposed name, date, label, category, storage location and quantity before saving.'},
  {icon:'☁️',title:'Save to Firebase Firestore',body:'When signed in, grocery details sync through Cloud Firestore so the same pantry is available on every signed-in household device.'},
  {icon:'🏠',title:'Keep the household in sync',body:'Choose a name on each device. Adds, edits and “Use 1” actions appear in the shared activity feed so everyone can see what changed.'},
  {icon:'🔔',title:'Turn on expiration reminders',body:'Enable notifications on each phone to receive 4-day, 1-day and same-day reminders even when the installed SmartPantry web app is closed.'}
];
export default function OnboardingGuide({onClose,onStartScan}) {
  const [step,setStep] = useState(0);
  const current=ONBOARDING_STEPS[step];
  return <section className="onboarding" aria-label="SmartPantry first-time guide">
    <div className="onboarding-top"><div><span className="eyebrow">QUICK START GUIDE</span><h2>Learn SmartPantry in six steps</h2></div>
      <button className="secondary-button" type="button" onClick={onClose}>Skip tutorial</button></div>
    <div className="onboarding-progress" aria-label={`Step ${step+1} of ${ONBOARDING_STEPS.length}`}>
      {ONBOARDING_STEPS.map((item,index)=><span key={item.title} className={index<=step?'active':''}/>)}</div>
    <div className="onboarding-content onboarding-step-enter" key={step}><div className="onboarding-icon" aria-hidden="true">{current.icon}</div>
      <div><small>Step {step+1} of {ONBOARDING_STEPS.length}</small><h3>{current.title}</h3><p>{current.body}</p></div></div>
    <div className="onboarding-actions">
      {step>0 && <button className="secondary-button" type="button" onClick={()=>setStep(x=>x-1)}>Back</button>}
      {step<ONBOARDING_STEPS.length-1 ? <button className="primary-button" type="button" onClick={()=>setStep(x=>x+1)}>Next step</button> :
        <button className="primary-button" type="button" onClick={()=>{onClose();onStartScan();}}>Start scanning</button>}
    </div>
  </section>;
}
