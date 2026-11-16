import React, { useEffect, useRef, useState } from 'react';
import { createWorker, PSM } from 'tesseract.js';
import { verifyDateReadings } from '../utils/dateVerification';

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

export default function DateCropScanner({ photos, onResult }) {
  const [source, setSource] = useState('product');
  const [mode, setMode] = useState('contrast');
  const [zoom, setZoom] = useState(2);
  const [rotation, setRotation] = useState(0);
  const [originalPreview, setOriginalPreview] = useState('');
  const [selection, setSelection] = useState(null);
  const [drawing, setDrawing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState('');
  const imgRef = useRef(null);
  const photo = photos[source];

  useEffect(() => { setSelection(null); setPreview(''); setOriginalPreview(''); setStatus(''); }, [source, photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const position = (e) => {
    const rect = imgRef.current.getBoundingClientRect();
    return { x: clamp((e.clientX - rect.left) / rect.width, 0, 1), y: clamp((e.clientY - rect.top) / rect.height, 0, 1) };
  };
  const start = (e) => {
    if (!photo) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = position(e);
    setDrawing({start:p, end:p});
    setSelection(null);
  };
  const move = (e) => { if (drawing) setDrawing(old => old && ({...old, end:position(e)})); };
  const end = (e) => {
    if (!drawing) return;
    const p = position(e);
    const s = {x:Math.min(drawing.start.x,p.x), y:Math.min(drawing.start.y,p.y), w:Math.abs(drawing.start.x-p.x), h:Math.abs(drawing.start.y-p.y)};
    setSelection(s.w >= .015 && s.h >= .015 ? s : null);
    setDrawing(null);
  };
  const active = drawing ? {x:Math.min(drawing.start.x,drawing.end.x),y:Math.min(drawing.start.y,drawing.end.y),w:Math.abs(drawing.start.x-drawing.end.x),h:Math.abs(drawing.start.y-drawing.end.y)} : selection;

  const rescan = async () => {
    if (!photo || !imgRef.current) return;
    setBusy(true); setStatus('Cropping and enhancing the date area…');
    try {
      const img = imgRef.current;
      if (!img.complete || !img.naturalWidth) throw new Error('Image has not loaded yet');
      const s = selection || {x:0,y:0,w:1,h:1};
      const sx=Math.floor(s.x*img.naturalWidth), sy=Math.floor(s.y*img.naturalHeight);
      const sw=Math.max(1,Math.floor(s.w*img.naturalWidth)), sh=Math.max(1,Math.floor(s.h*img.naturalHeight));
      const scale=Math.min(4,Math.max(1,zoom), 3200/sw, 2200/sh);
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(sw*scale)); canvas.height=Math.max(1,Math.round(sh*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
      // Save the unprocessed crop for a side-by-side comparison.
      setOriginalPreview(canvas.toDataURL('image/png'));
      // Rotate the crop around its center. A slightly tilted date label can
      // confuse line segmentation even when the characters look legible.
      if (rotation !== 0) {
        const rotated=document.createElement('canvas');
        rotated.width=canvas.width; rotated.height=canvas.height;
        const rc=rotated.getContext('2d');
        rc.fillStyle='#ffffff'; rc.fillRect(0,0,rotated.width,rotated.height);
        rc.translate(rotated.width/2,rotated.height/2);
        rc.rotate(rotation*Math.PI/180);
        rc.drawImage(canvas,-canvas.width/2,-canvas.height/2);
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(rotated,0,0);
      }
      const rotatedOriginal=document.createElement('canvas');
      rotatedOriginal.width=canvas.width; rotatedOriginal.height=canvas.height;
      rotatedOriginal.getContext('2d').drawImage(canvas,0,0);
      if (mode!=='original') {
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
        const data=pixels.data;
        for(let i=0;i<data.length;i+=4) {
          const g=.299*data[i]+.587*data[i+1]+.114*data[i+2];
          let v=mode==='bw' ? (g>145?255:0) : mode==='contrast' ? (g-128)*2.1+128 : g;
          v=clamp(v,0,255); data[i]=data[i+1]=data[i+2]=v;
        }
        ctx.putImageData(pixels,0,0);
      }
      // Adaptive local thresholding helps dot-matrix ink on curved packaging.
      // Keep a separate image; do not destroy the original/enhanced OCR passes.
      const adaptive=document.createElement('canvas');
      adaptive.width=canvas.width; adaptive.height=canvas.height;
      const ac=adaptive.getContext('2d',{willReadFrequently:true});
      ac.drawImage(rotatedOriginal,0,0);
      const pixels=ac.getImageData(0,0,adaptive.width,adaptive.height);
      const d=pixels.data, w=adaptive.width, h=adaptive.height;
      const gray=new Uint8Array(w*h);
      for(let j=0;j<gray.length;j++) gray[j]=Math.round(.299*d[j*4]+.587*d[j*4+1]+.114*d[j*4+2]);
      // Integral image makes each local average constant-time.
      const integral=new Float64Array((w+1)*(h+1));
      for(let y=1;y<=h;y++) {let row=0;for(let x=1;x<=w;x++) {row+=gray[(y-1)*w+x-1];integral[y*(w+1)+x]=integral[(y-1)*(w+1)+x]+row;}}
      const radius=Math.max(8,Math.round(Math.min(w,h)/25));
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const x0=Math.max(0,x-radius),y0=Math.max(0,y-radius),x1=Math.min(w,x+radius+1),y1=Math.min(h,y+radius+1);
        const avg=(integral[y1*(w+1)+x1]-integral[y0*(w+1)+x1]-integral[y1*(w+1)+x0]+integral[y0*(w+1)+x0])/((x1-x0)*(y1-y0));
        const v=gray[y*w+x] < avg-12 ? 0:255;
        const k=(y*w+x)*4;d[k]=d[k+1]=d[k+2]=v;
      }
      ac.putImageData(pixels,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (!blob) throw new Error('Unable to create enhanced image');
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(blob));
      setStatus('Reading the selected area with Tesseract…');
      // Multiple independent OCR settings expose disagreements rather than hiding them.
      const worker = await createWorker('eng');
      const readings = [];
      try {
        const modes = [
          {name:'original block', psm:PSM.SINGLE_BLOCK, source:rotatedOriginal},
          {name:'enhanced block', psm:PSM.SINGLE_BLOCK, source:canvas},
          {name:'adaptive block', psm:PSM.SINGLE_BLOCK, source:adaptive},
          {name:'adaptive line', psm:PSM.SINGLE_LINE, source:adaptive},
          {name:'original sparse', psm:PSM.SPARSE_TEXT, source:rotatedOriginal},
          {name:'date-focused', psm:PSM.SINGLE_LINE, source:adaptive, whitelist:'0123456789./- ABCDEFGHIJKLMNOPQRSTUVWXYZ'}
        ];
        for (const pass of modes) {
          await worker.setParameters({tessedit_pageseg_mode:pass.psm, tessedit_char_whitelist:pass.whitelist || ''});
          const recognition=await worker.recognize(pass.source || original);
          readings.push({name:pass.name,text:recognition.data.text || ''});
        }
      } finally { await worker.terminate(); }
      const result=verifyDateReadings(readings);
      onResult(result);
      setStatus(result.date
        ? `Possible date: ${result.date}. ${result.ocrDisagreement ? 'OCR passes disagree. ' : ''}Check the year and date order against the package before saving.`
        : 'OCR could not confirm a complete date. Review the OCR readings below and enter the date manually.');
    } catch (error) { setStatus(`Could not rescan: ${error.message}`); }
    finally { setBusy(false); }
  };

  if (!photos.product && !photos.date) return null;
  return <div className="date-crop-panel">
    <h3>Improve expiration-date scan</h3>
    <p>Select the photo containing the printed date, drag a box around the date, then enhance and rescan. The original photos and barcode lookup stay unchanged.</p>
    <div className="date-crop-controls">
      <label>Photo <select value={source} onChange={e=>setSource(e.target.value)}><option value="product" disabled={!photos.product}>Photo 1</option><option value="date" disabled={!photos.date}>Photo 2</option></select></label>
      <label>Enhancement <select value={mode} onChange={e=>setMode(e.target.value)}><option value="contrast">High contrast</option><option value="bw">Black and white</option><option value="gray">Grayscale</option><option value="original">Original color</option></select></label>
      <label>Straighten <select value={rotation} onChange={e=>setRotation(Number(e.target.value))}>{[-15,-10,-5,-3,0,3,5,10,15].map(n=><option key={n} value={n}>{n}°</option>)}</select></label>
      <label>Zoom <select value={zoom} onChange={e=>setZoom(Number(e.target.value))}><option value={1}>1×</option><option value={2}>2×</option><option value={3}>3×</option><option value={4}>4×</option></select></label>
    </div>
    {photo && <div className="date-crop-stage" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>setDrawing(null)}>
      <img ref={imgRef} src={photo} alt="Select printed date to crop" draggable="false" />
      {active && <div className="date-crop-selection" style={{left:`${active.x*100}%`,top:`${active.y*100}%`,width:`${active.w*100}%`,height:`${active.h*100}%`}} />}
    </div>}
    <div className="date-crop-actions"><button type="button" className="secondary-button" onClick={()=>setSelection(null)}>Clear crop</button><button type="button" onClick={rescan} disabled={busy || !photo}>{busy?'Rescanning…':'Enhance & rescan date'}</button></div>
    {(preview || originalPreview) && <div className="date-crop-comparison">
      {originalPreview && <div className="date-crop-preview"><span>Original crop:</span><img src={originalPreview} alt="Original unenhanced date crop" /></div>}
      {preview && <div className="date-crop-preview"><span>Enhanced crop:</span><img src={preview} alt="Enhanced date crop" /></div>}
    </div>}
    {status && <p role="status" className="date-crop-status">{status}</p>}
  </div>;
}
