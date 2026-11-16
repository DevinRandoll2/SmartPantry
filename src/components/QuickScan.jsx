import React, {useRef,useState} from 'react';
import {scanPhotoBatch} from '../services/photoBatchScan';
import {getUseGuidance} from '../services/smartScan';
import {makePhotoPreview} from '../utils/photoCompression';
import {isNativeApp} from '../services/reminders';
import {getCloudPhotoAllowance, CLOUD_PHOTOS_PER_MONTH, isCloudScanEnabled, setCloudScanEnabled} from '../services/cloudUsage';

const BLANK = {product:'',date:'',dateLabel:'Not specified',location:'Pantry',category:'Other',quantity:1,barcode:''};

/** Two-stage mobile UX: capture up to two photos, then tap Scan Photos once. */
export default function QuickScan({onAdd,onCancel,onAdvanced}) {
  const cameraRef=useRef(null);
  const galleryRef=useRef(null);
  const slotRef=useRef(null);
  const runRef=useRef(0);
  const [photos,setPhotos]=useState([]);
  const [result,setResult]=useState(null);
  const [fields,setFields]=useState({...BLANK});
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const [working,setWorking]=useState(false);
  const [scanSeconds,setScanSeconds]=useState(null);
  const [editing,setEditing]=useState(false);
  const [dateApproved,setDateApproved]=useState(false);
  const [cloudAllowance,setCloudAllowance]=useState(()=>getCloudPhotoAllowance());
  const [cloudEnabled,setCloudEnabled]=useState(()=>isCloudScanEnabled());

  function clearScan() {
    ++runRef.current;
    setResult(null);setFields({...BLANK});setEditing(false);
    setError('');setDateApproved(false);setProgress('');setScanSeconds(null);
  }
  async function attachFiles(selectedFiles,slot) {
    const selected=Array.from(selectedFiles||[]).slice(0,slot===null?2:1);
    if (!selected.length) return;
    const invalid=selected.find(file=>!file.type.startsWith('image/')||file.size>20*1024*1024);
    if (invalid) {setError('Choose image files smaller than 20 MB each.');return;}
    try {
      const entries=await Promise.all(selected.map(async file=>({file,preview:await makePhotoPreview(file)})));
      clearScan();
      setPhotos(previous=>{
        if (slot===null) return entries.slice(0,2);
        const next=[...previous];
        next[slot]=entries[0];
        return next.slice(0,2);
      });
    } catch(err) {setError(`Could not prepare photo: ${err.message}`);}
  }
  async function cameraInputChanged(event) {
    const file=event.target.files?.[0];event.target.value='';
    if (file) await attachFiles([file],slotRef.current);
  }
  async function galleryInputChanged(event) {
    const files=Array.from(event.target.files||[]);event.target.value='';
    if (files.length) await attachFiles(files,slotRef.current);
  }
  function openGallery(slot=null) {slotRef.current=slot;galleryRef.current?.click();}
  async function openCamera(slot) {
    slotRef.current=slot;
    if (!await isNativeApp()) {cameraRef.current?.click();return;}
    try {
      const {Camera,CameraResultType,CameraSource}=await import('@capacitor/camera');
      const photo=await Camera.getPhoto({quality:95,allowEditing:false,
        resultType:CameraResultType.Uri,source:CameraSource.Camera,correctOrientation:true});
      if (!photo.webPath) throw new Error('The camera did not return a photo.');
      const response=await fetch(photo.webPath);
      if (!response.ok) throw new Error('Could not load the photo.');
      const blob=await response.blob();
      await attachFiles([new File([blob], `smartpantry-photo-${slot+1}.jpg`,
        {type:blob.type||'image/jpeg'})],slot);
    } catch(err) {
      if (!/cancel|user cancelled|no image selected/i.test(err.message||''))
        setError(`Camera unavailable: ${err.message}. Try choosing a saved photo.`);
    }
  }
  async function scanPhotos() {
    if (!photos.length || working) return;
    const run=++runRef.current;
    const startedAt=performance.now();
    setWorking(true);setResult(null);setEditing(false);setError('');setDateApproved(false);setScanSeconds(null);
    try {
      const next=await scanPhotoBatch(photos.map(item=>item.file),text=>{
        if(run===runRef.current)setProgress(text);
      });
      if (run!==runRef.current) return;
      setResult(next);
      setScanSeconds(((performance.now()-startedAt)/1000).toFixed(1));
      setCloudAllowance(getCloudPhotoAllowance());
      setFields({product:next.product,date:next.date,dateLabel:next.dateLabel,
        location:next.location,category:next.category,quantity:1,barcode:next.barcode});
      setProgress('Scan complete — review the suggested details.');
    } catch(err) {if(run===runRef.current)setError(`Couldn't scan photos: ${err.message}`);}
    finally {setCloudAllowance(getCloudPhotoAllowance());if(run===runRef.current)setWorking(false);}
  }
  function save() {
    if (!fields.product.trim() || !fields.date) {
      setError('A product name and verified printed date are needed. Try retaking a photo or correct the details.');return;
    }
    if (result?.dateNeedsReview && fields.date===result.date && !dateApproved) {
      setError('Please verify the date printed on the package using the checkbox.');return;
    }
    onAdd({...fields,product:fields.product.trim(),image:photos[0]?.preview||null,
      dateImage:photos[1]?.preview||null,confidence:null,
      recognitionSource:result?.source||'Manual review',reminderDays:4});
  }
  const guidance=getUseGuidance(fields);
  const setField=(key,value)=>{setFields(current=>({...current,[key]:value}));setError('');};
  const canSave=Boolean(fields.product.trim() && fields.date && !working && !(result?.dateNeedsReview && fields.date===result.date && !dateApproved));
  return <section className="quick-card" aria-label="Smart Scan grocery item">
    <div className="quick-top"><div><span className="eyebrow">SMART CAMERA SCAN · ONE OR TWO PHOTOS</span>
      <h2>Snap both sides. Then scan.</h2>
      <p>Take the front label and, if needed, the back with the printed date. SmartPantry waits until you tap Scan, then fills in the details.</p></div>
      <button type="button" className="close-button" aria-label="Close" onClick={onCancel}>×</button></div>
    <div className="photo-collection" aria-label="Photos to scan">
      {[0,1].map(slot=><div className={`capture-slot ${photos[slot]?'has-photo':''}`} key={slot}>
        <div className="capture-slot-heading"><strong>{slot===0?'1 · Front / product name':'2 · Back / expiration date'}</strong>
          <small>{slot===0?'Start with the product label':'Optional if the date is on the front'}</small></div>
        {photos[slot]
          ? <><img src={photos[slot].preview} alt={`${slot===0?'Front':'Back'} package photo ready to scan`}/>
            <div className="capture-slot-actions">
              <button type="button" className="secondary-button" disabled={working} onClick={()=>openCamera(slot)}>Retake</button>
              <button type="button" className="secondary-button" disabled={working} onClick={()=>openGallery(slot)}>Replace</button>
              {slot===1&&<button type="button" className="secondary-button" disabled={working} onClick={()=>{clearScan();setPhotos(current=>current.slice(0,1));}}>Remove</button>}
            </div></>
          : <div className="capture-slot-empty"><span aria-hidden="true">{slot===0?'📦':'📅'}</span>
            <div className="capture-slot-actions">
              <button type="button" className={slot===0?'primary-button':'secondary-button'} disabled={working||(!slot&&photos.length>0)} onClick={()=>openCamera(slot)}>{slot===0?'📷 Take front photo':'📷 Add back photo'}</button>
              <button type="button" className="secondary-button" disabled={working} onClick={()=>openGallery(slot===0&&!photos.length?null:slot)}>Choose saved</button>
            </div></div>}
      </div>)}
    </div>
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={cameraInputChanged}/>
    <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={galleryInputChanged}/>
    <p className="scan-tip">No typing required to capture photos. If you choose multiple saved photos, the first is treated as the front and second as the back. Verify the results before saving.</p>
    <div className="scan-batch-actions">
      <button className="primary-button big-scan" type="button" disabled={!photos[0]||working} onClick={scanPhotos}>
        {working?'Scanning photos…':`${cloudEnabled?'☁':'📱'} Scan ${photos.length} ${photos.length===1?'photo':'photos'} ${cloudEnabled?'with Google Vision':'locally'}`}
      </button>
      <span>{photos.length}/2 photos added · {cloudEnabled?'Google Vision first, Tesseract backup':'Tesseract only'}</span>
    </div>
    <div className="cloud-allowance" role="note">
      <label className="cloud-choice"><input type="checkbox" checked={cloudEnabled} disabled={working} onChange={e=>{const enabled=e.target.checked;if(setCloudScanEnabled(enabled))setCloudEnabled(enabled);}}/> <strong>Use Google Vision first</strong> <span>{cloudEnabled?'ON':'OFF — Tesseract only on this device'}</span></label>
      <div><strong>☁ Cloud photo allowance:</strong> {cloudAllowance.remaining} of {CLOUD_PHOTOS_PER_MONTH} photo requests remaining this month on this browser.</div>
      <small>Turn off Google Vision when you don't need it. This is an on-device preference/guard, not a Google-wide quota or a guarantee against charges from other users.</small>
    </div>
    {working && <div className="quick-progress" role="status"><span className="spinner"/> {progress || 'Scanning the selected photos…'} This can take longer on the first scan.</div>}
    {error && <div className="quick-alert" role="alert">{error}</div>}
    {result && <div className="quick-results batch-results">
      <div className="quick-preview"><img src={photos[0].preview} alt="Front grocery package"/>
        {photos[1]&&<img src={photos[1].preview} alt="Back grocery package"/>}</div>
      <div className="quick-data">
        <div className="quick-found"><strong>{fields.product||'Product not identified'}</strong><span>{result.source}</span></div>
        {scanSeconds && <p className="scan-speed-result" role="status">⚡ OCR finished in {scanSeconds} seconds. Review the detected details below.</p>}
        <div className="ocr-engine-status" role="status">
          {result.photoSources?.map((engine,index)=><div key={index}>☁ Photo {index+1}: {engine}</div>)}
          {result.cloudStatus==='fallback'&&<div>↩ Google Vision unavailable; Tesseract handled the scan.</div>}
        </div>
        <div className="auto-review-heading">
          <div><span className="eyebrow">READY FOR YOUR REVIEW</span><h3>Auto-filled product details</h3></div>
          <p>Everything detected is filled in below. <strong>No typing needed if it's right.</strong> Tap only a field that needs correcting.</p>
        </div>
        <div className="quick-edit-grid smart-review-grid" aria-label="Automatically filled product information, editable before saving">
          <label>Product name <span className="field-origin">{fields.product?'Detected from packaging':'Not recognized'}</span><input aria-label="Product name" placeholder="Not identified — correction needed" value={fields.product} onChange={e=>setField('product',e.target.value)}/></label>
          <label>Expiration / best-by date <span className="field-origin">{fields.date?(result?.dateYearInferred && fields.date===result.date?'Month/day read · current year assumed':'Read from printed text'):'Not detected'}</span><input aria-label="Expiration date" type="date" value={fields.date} onChange={e=>setField('date',e.target.value)}/></label>
          <label>Date label<select aria-label="Date label" value={fields.dateLabel} onChange={e=>setField('dateLabel',e.target.value)}>{['Not specified','Expiration','Best By','Use By','Sell By'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Category <span className="field-origin">{fields.product?'Suggested automatically':'Not established'}</span><select aria-label="Category" value={fields.category} onChange={e=>setField('category',e.target.value)}>{['Other','Bakery','Dairy','Produce','Meat','Frozen','Beverage','Snacks','Spreads'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Store in <span className="field-origin">Suggested, check package</span><select aria-label="Storage location" value={fields.location} onChange={e=>setField('location',e.target.value)}>{['Pantry','Fridge','Freezer','Counter','Cabinet'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Quantity <span className="field-origin">Defaults to 1</span><input aria-label="Quantity" type="number" min="1" max="99" value={fields.quantity} onChange={e=>setField('quantity',Math.max(1,+e.target.value||1))}/></label>
        </div>
        {result.dateYearInferred && fields.date===result.date && <div className="quick-review" role="alert"><strong>⚠ Year not printed — {fields.date.slice(0,4)} was assumed.</strong><p>SmartPantry read the month and day, then filled in the current year. This is a suggestion, not a verified expiration date. Check the packaging and change the year if necessary before confirming.</p></div>}
        {(!fields.product||!fields.date)&&<p className="missing-evidence-note">Missing a field? Retake a clearer photo or correct only that field. SmartPantry won't invent a product name or date.</p>}
        <div className="quick-guidance"><strong>When to use it</strong><p>{guidance.usage}</p><p>{guidance.storage}</p><small>Enable reminders to receive notifications 4 days before and 1 day before the printed date, plus on the date. Storage suggestions are not food-safety guarantees.</small></div>
        {result.warnings?.length>0&&<div className="quick-review" role="status">{result.warnings.map((warn,i)=><p key={i}>⚠ {warn}</p>)}</div>}
        {result.visualSuggestion&&<button type="button" className="secondary-button" onClick={()=>{
          const guess=result.visualSuggestion;
          setFields(current=>({...current,product:guess.product,category:guess.category,location:guess.location}));setEditing(true);
        }}>Use visual suggestion: {result.visualSuggestion.product} (verify)</button>}
        {result.dateNeedsReview&&fields.date===result.date&&<label className="quick-confirm"><input type="checkbox" checked={dateApproved} onChange={e=>setDateApproved(e.target.checked)}/><span>{result.dateYearInferred?'I understand the year was assumed, and I have checked and confirmed the suggested year and date.':'I checked the physical package and verified the printed date and year.'}</span></label>}
        <p className="review-explanation">The scanned values are a review draft. Nothing is saved to your inventory until you confirm.</p>
        <div className="quick-footer"><button type="button" className="primary-button" disabled={!canSave} onClick={save}>✓ Confirm &amp; Save to Inventory</button>
          <button type="button" className="secondary-button" disabled={working} onClick={()=>{clearScan();setPhotos([]);}}>Start new scan</button></div>
        {result.rawText&&<details className="ocr-details"><summary>See text recognized by OCR</summary><pre>{result.rawText}</pre></details>}
      </div>
    </div>}
    <div className="advanced-link"><button type="button" onClick={onAdvanced}>Advanced: manual barcode, date crop and correction tools →</button></div>
  </section>;
}
