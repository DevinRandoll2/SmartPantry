import React, { useEffect, useRef, useState } from "react";
import {makePhotoPreview} from '../utils/photoCompression';
import { scanAdvancedPhoto } from "../services/advancedPhotoScan";
import { mergeScanResults } from "../utils/groceryParser";
import { lookupBarcode, normalizeBarcode } from "../utils/barcodeLookup";
import DateCropScanner from "./DateCropScanner";
import { recognizeAppearance } from "../utils/visualRecognition";

const emptyForm = {
  product: "",
  date: "",
  location: "Pantry",
  quantity: 1,
  category: "Other",
  dateLabel: "Not specified",
  confidence: null,
  barcode: ""
};

export default function AddItem({
  onAdd,
  onUpdate,
  editItem,
  onCancel
}) {
  const [image, setImage] = useState(null);
  const scanResultsRef = useRef({ product: null, date: null });
  const manuallyEditedRef = useRef(new Set());
  const [dateImage, setDateImage] = useState(null);
  const [scanResults, setScanResults] = useState({ product: null, date: null });
  const [form, setForm] = useState(emptyForm);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [scanSources, setScanSources] = useState({product:null,date:null});
  const [message, setMessage] = useState("");
  const [rawText, setRawText] = useState("");
  const [yearConfirmed, setYearConfirmed] = useState(false);
  const [cropReview, setCropReview] = useState(null);
  const [cropConfirmed, setCropConfirmed] = useState(false);
  const [inferredDate, setInferredDate] = useState(null);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [barcodeMessage, setBarcodeMessage] = useState("");
  const [barcodeInfo, setBarcodeInfo] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const barcodeReaderRef = useRef(null);
  const cameraScannerRef = useRef(null);
  const barcodeRequestRef = useRef(0);
  const barcodeInputRef = useRef(null);
  const autoBarcodeVersionRef = useRef(0);
  const [autoBarcodeStatus, setAutoBarcodeStatus] = useState("");
  const [visualStatus, setVisualStatus] = useState("");
  const [visualCandidate, setVisualCandidate] = useState(null);
  const visualVersionRef = useRef(0);
  const mergedReview = mergeScanResults(scanResults);
  const uploadVersionRef = useRef({ product: 0, date: 0 });

  // Load an existing item when editing.
  useEffect(() => {
    if (editItem) {
      setForm({
        product: editItem.product || "",
        date: editItem.date || "",
        location: editItem.location || "Fridge",
        quantity: editItem.quantity || 1,
        category: editItem.category || "Other",
        dateLabel: editItem.dateLabel || "Not specified",
        confidence: editItem.confidence || null,
        barcode: editItem.barcode || ""
      });

      setImage(editItem.image || null);
      setDateImage(editItem.dateImage || null);
    } else {
      setForm(emptyForm);
      setImage(null);
      setDateImage(null);
    }
    setScanResults({ product: null, date: null });
    scanResultsRef.current = { product: null, date: null };
    uploadVersionRef.current = { product: 0, date: 0 };
    manuallyEditedRef.current = new Set();

    setMessage("");
    setScanProgress("");
    setScanSources({product:null,date:null});
    setInferredDate(null);
    setYearConfirmed(false);
    setCropReview(null); setCropConfirmed(false);
    setRawText("");
    setBarcodeInput(editItem?.barcode || "");
    setBarcodeInfo(null);
    setBarcodeMessage("");
    barcodeRequestRef.current += 1;
    autoBarcodeVersionRef.current += 1;
    setAutoBarcodeStatus("");
    setVisualStatus(""); setVisualCandidate(null); visualVersionRef.current += 1;
  }, [editItem]);

  const stopCamera = async () => {
    const scanner = cameraScannerRef.current;
    cameraScannerRef.current = null;
    if (scanner) {
      try { await scanner.stop(); } catch { /* already stopped */ }
      try { scanner.clear(); } catch { /* reader may be unmounted */ }
    }
    setCameraActive(false);
  };
  useEffect(() => () => {
    barcodeRequestRef.current += 1;
    const scanner = cameraScannerRef.current;
    if (scanner) { scanner.stop().catch(() => {}).finally(() => { try { scanner.clear(); } catch {} }); }
  }, []);

  const applyBarcode = async (code, shouldApply = () => true) => {
    const request = ++barcodeRequestRef.current;
    let normalized;
    try { normalized = normalizeBarcode(code); }
    catch (error) { setBarcodeMessage(error.message); return; }
    setBarcodeInput(normalized);
    setBarcodeBusy(true);
    setBarcodeMessage('Looking up product in Open Food Facts...');
    try {
      const result = await lookupBarcode(normalized);
      if (request !== barcodeRequestRef.current || !shouldApply()) return;
      if (!result) {
        setBarcodeInfo(null);
        setBarcodeMessage('Barcode read, but no named product was found. Enter its name manually; OCR dates remain available.');
        setForm(current => ({...current, barcode:normalized}));
        return;
      }
      setBarcodeInfo(result);
      setForm(current => ({...current, barcode:normalized, product:result.product, category:result.category, location:result.location}));
      // A successful barcode lookup takes precedence over ambiguous logo/ingredient OCR.
      ['product','category','location'].forEach(field => manuallyEditedRef.current.add(field));
      setBarcodeMessage(`Product found: ${result.product}${result.brand ? ` (${result.brand})` : ''}. Confirm details before saving.`);
    } catch (error) {
      if (request === barcodeRequestRef.current && shouldApply()) setBarcodeMessage(`Lookup failed: ${error.message}. You can still enter the product manually.`);
    } finally { if (request === barcodeRequestRef.current) setBarcodeBusy(false); }
  };

  // Automatically inspect each uploaded photo for a barcode. OCR remains independent:
  // no barcode or no database match never prevents expiration-date detection.
  const autoIdentifyBarcode = async (file, role, uploadVersion) => {
    const token = ++autoBarcodeVersionRef.current;
    const isCurrent = () => token === autoBarcodeVersionRef.current &&
      uploadVersionRef.current[role] === uploadVersion;
    setAutoBarcodeStatus('Checking uploaded photo for a product barcode...');
    let scanner;
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      if (!isCurrent()) return;
      // Use a dedicated reader so the manual barcode/camera reader is unaffected.
      scanner = new Html5Qrcode('smartpantry-auto-barcode-reader', {
        formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E]
      });
      const code = await scanner.scanFile(file, false);
      if (!isCurrent()) return;
      setAutoBarcodeStatus(`Barcode ${code} detected. Looking up product...`);
      await applyBarcode(code, isCurrent);
      if (isCurrent()) setAutoBarcodeStatus('Barcode scanned. Check the product name and category above.');
    } catch (error) {
      if (isCurrent()) setAutoBarcodeStatus('No readable barcode in this photo. Product-name OCR and manual barcode lookup are still available.');
    } finally {
      try { scanner?.clear(); } catch { /* scanner may already be cleared */ }
    }
  };

  const scanBarcodeFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setBarcodeMessage('Choose a barcode image.'); return; }
    setBarcodeBusy(true);
    setBarcodeMessage('Reading barcode from photo...');
    let scanner;
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      scanner = new Html5Qrcode('smartpantry-barcode-reader', {formatsToSupport:[Html5QrcodeSupportedFormats.EAN_13,Html5QrcodeSupportedFormats.EAN_8,Html5QrcodeSupportedFormats.UPC_A,Html5QrcodeSupportedFormats.UPC_E]});
      const code = await scanner.scanFile(file, false);
      await applyBarcode(code);
    } catch (error) { setBarcodeMessage(`Could not read a barcode from this image. Try a close-up, or type the barcode. (${error.message})`); }
    finally { try {scanner?.clear();} catch {} setBarcodeBusy(false); }
  };

  const startCamera = async () => {
    setBarcodeMessage('Starting camera...');
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      const scanner = new Html5Qrcode('smartpantry-barcode-reader', {formatsToSupport:[Html5QrcodeSupportedFormats.EAN_13,Html5QrcodeSupportedFormats.EAN_8,Html5QrcodeSupportedFormats.UPC_A,Html5QrcodeSupportedFormats.UPC_E]});
      cameraScannerRef.current = scanner;
      await scanner.start({facingMode:'environment'}, {fps:10,qrbox:{width:250,height:140}}, async code => {
        await stopCamera();
        applyBarcode(code);
      });
      setCameraActive(true);
      setBarcodeMessage('Point the camera at the product barcode.');
    } catch (error) {
      await stopCamera();
      setBarcodeMessage(`Camera unavailable: ${error.message}. Use a barcode photo or type the code instead.`);
    }
  };

  const applyVisualSuggestion = (candidate) => {
    if (!candidate) return;
    setForm(current => ({...current, product:candidate.product, category:candidate.category, location:candidate.location}));
    ['product','category','location'].forEach(field => manuallyEditedRef.current.add(field));
    setVisualStatus(`Visual suggestion applied: ${candidate.product}. Verify before saving.`);
    setVisualCandidate(null);
  };

  const autoIdentifyAppearance = async (file, role, version) => {
    const token = ++visualVersionRef.current;
    setVisualStatus('Analyzing grocery appearance on your device (first scan downloads a model)...');
    try {
      const {candidate, predictions} = await recognizeAppearance(file);
      if (token !== visualVersionRef.current || version !== uploadVersionRef.current[role]) return;
      if (!candidate || (candidate.score < 0.18 && !candidate.requiresConfirmation)) {
        setVisualStatus('Appearance recognition was uncertain across the full image and four food-region crops. Try a photo without a large sticker, or enter the product name.');
        return;
      }
      setVisualCandidate(candidate);
      setVisualStatus(candidate.requiresConfirmation ? `The model detected a jug-like container (“${candidate.label}”). It might contain milk or another liquid. Confirm Milk below only if correct.` : `Appearance suggests ${candidate.product} (${Math.round(candidate.score*100)}% model score; detected “${candidate.label}” in ${candidate.view} view). Review before applying.`);
      // Only auto-fill strong suggestions, and never overwrite barcode/OCR/manual product values.
      if (candidate.score >= 0.75 && !candidate.requiresConfirmation) {
        setForm(current => {
          if (current.product || manuallyEditedRef.current.has('product') || current.barcode) return current;
          return {...current, product:candidate.product,
            category:manuallyEditedRef.current.has('category') ? current.category : candidate.category,
            location:manuallyEditedRef.current.has('location') ? current.location : candidate.location};
        });
        setVisualStatus(`Appearance identified ${candidate.product} (${Math.round(candidate.score*100)}% model score). Please verify the suggested fields.`);
      }
    } catch (error) {
      if (token === visualVersionRef.current) setVisualStatus(`Appearance model unavailable: ${error.message}. Barcode and date OCR still work.`);
    }
  };

  // Both photos are scanned for ALL fields, irrespective of package side.
  const handleUpload = (role) => async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setMessage("Please choose an image smaller than 10 MB.");
      return;
    }
    const version = ++uploadVersionRef.current[role];
    autoBarcodeVersionRef.current += 1;
    setAutoBarcodeStatus("");
    setVisualCandidate(null); setVisualStatus(""); visualVersionRef.current += 1;
    let preview;
    try { preview = await makePhotoPreview(file,{maxSide:700,quality:0.65}); }
    catch { setMessage("Unable to preview this image. Try another photo."); return; }
    if (role === "product") setImage(preview);
    else setDateImage(preview);
    // Remove the previous result for this slot so a replacement can't reuse stale OCR.
    scanResultsRef.current = { ...scanResultsRef.current, [role]: null };
    setScanResults(scanResultsRef.current);
    setScanSources(current => ({...current,[role]:null}));
    if (!editItem && !scanResultsRef.current.product && !scanResultsRef.current.date) {
      manuallyEditedRef.current = new Set();
      setForm(emptyForm);
    }
    setAnalyzing(true);
    setMessage("Scanning photo for product details and printed dates...");
    setScanProgress("Scanning with Google Cloud Vision...");
    // Barcode and appearance recognition stay independent of cloud OCR.
    void autoIdentifyBarcode(file, role, version);
    void autoIdentifyAppearance(file, role, version);
    try {
      const result = await scanAdvancedPhoto(file, role, setScanProgress);
      if (version !== uploadVersionRef.current[role]) return;
      const next = { ...scanResultsRef.current, [role]: result };
      scanResultsRef.current = next;
      setScanResults(next);
      setScanSources(current => ({...current,[role]:result.engine}));
      setRawText(["PHOTO 1", next.product?.rawText || "(not scanned)", "PHOTO 2", next.date?.rawText || "(not scanned)"].join("\n\n"));
      const merged = mergeScanResults(next);
      setForm(current => {
        const updated = { ...current, confidence: merged.confidence };
        // Respect anything the user deliberately typed or selected.
        for (const field of ["product", "date", "category", "location", "dateLabel"]) {
          if (!manuallyEditedRef.current.has(field)) {
            if (field === "dateLabel") updated[field] = merged.dateLabel || "Not specified";
            else if (field === "product") updated[field] = merged.product || current.product || "";
            else if (field === "date") updated[field] = merged.date || "";
            else updated[field] = merged.product ? merged[field] : current[field];
          }
        }
        return updated;
      });
      setInferredDate(merged.dateYearInferred ? merged.date : null);
      setYearConfirmed(false);
      const sourceMessage = `${role === 'product' ? 'Photo 1' : 'Photo 2'}: ${result.engine}. `;
      setMessage(sourceMessage + (merged.dateNeedsReview
        ? "Date detected, but its format, label, or conflicting readings need review. Confirm before saving."
        : merged.product && merged.date
          ? "Product and date detected. Please verify both before saving."
          : "Scan finished. Add another photo or correct any missing information manually."));
    } catch (error) {
      if (version !== uploadVersionRef.current[role]) return;
      console.error("SmartPantry OCR error:", error);
      setMessage("OCR couldn't read this image. Try a clearer photo or enter details manually.");
    } finally { if (version === uploadVersionRef.current[role]) { setAnalyzing(false); setScanProgress(""); } }
  };

  // Update form fields manually.
  const handleChange = (e) => {
    const { name, value } = e.target;
    manuallyEditedRef.current.add(name);
    if (name === 'date') { setInferredDate(null); setYearConfirmed(false); setCropReview(null); setCropConfirmed(false); }

    setForm((current) => ({
      ...current,
      [name]:
        name === "quantity"
          ? Number(value)
          : value
    }));
  };

  // Save grocery to inventory.
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!form.product.trim()) {
      setMessage(
        "Please enter or confirm the product name."
      );
      return;
    }

    if (!form.date) {
      setMessage(
        "Please enter or confirm the expiration date."
      );
      return;
    }

    if (inferredDate && form.date === inferredDate && !yearConfirmed) {
      setMessage('Please confirm the suggested year before saving.');
      return;
    }
    if (cropReview && form.date === cropReview.date && !cropConfirmed) {
      setMessage("Please confirm the date and its format against the printed package before saving.");
      return;
    }
    if (!form.location) {
      setMessage(
        "Please select a storage location."
      );
      return;
    }

    const itemData = {
      ...form,
      product: form.product.trim(),
      image: image || dateImage,
      dateImage,
      barcode: form.barcode || ""
    };

    if (editItem) {
      onUpdate({
        ...editItem,
        ...itemData,
        updatedAt: new Date().toISOString()
      });
    } else {
      onAdd(itemData);
    }

    setForm(emptyForm);
    setImage(null);
    setDateImage(null);
    setMessage("");
    setScanProgress(""); setScanSources({product:null,date:null});
    setInferredDate(null);
    setYearConfirmed(false);
    setCropReview(null); setCropConfirmed(false);
    setRawText("");
    scanResultsRef.current = { product: null, date: null };
    manuallyEditedRef.current = new Set();
  };

  return (
    <section className="add-card">
      <div className="form-header">
        <div>
          <span className="eyebrow">
            {editItem
              ? "Update Grocery"
              : "Smart Capture"}
          </span>

          <h2>
            {editItem
              ? "Edit Grocery Item"
              : "Add Grocery Item"}
          </h2>

          <p>
            Upload one or two photos. Google Cloud Vision scans each image first;
            Tesseract is an automatic backup when needed. Confirm the detected fields before saving.
          </p>
        </div>

        <button
          type="button"
          className="close-button"
          onClick={onCancel}
          aria-label="Close"
        >
          ×
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="add-layout">

          {/* Two distinct photo slots for one grocery item */}
          <div className="photo-column">
            <div className="dual-photo-title">1. Photo 1 — any side</div>
            <label className="upload-area two-photo-upload">
              {image ? <img src={image} alt="First grocery package photo" className="preview" /> :
                <div className="upload-placeholder"><div className="camera-icon">📦</div><strong>Choose Photo 1</strong><span>Product or expiration date</span></div>}
              <input type="file" accept="image/*" onChange={handleUpload("product")} disabled={analyzing} hidden />
            </label>
            <label className="secondary-button upload-button">
              {image ? "Replace Photo 1" : "Choose Photo 1"}
              <input type="file" accept="image/*" onChange={handleUpload("product")} disabled={analyzing} hidden />
            </label>
            <div className="dual-photo-title">2. Photo 2 — optional</div>
            <label className="upload-area two-photo-upload">
              {dateImage ? <img src={dateImage} alt="Second grocery package photo" className="preview" /> :
                <div className="upload-placeholder"><div className="camera-icon">📅</div><strong>Add another photo</strong><span>Any side or close-up</span></div>}
              <input type="file" accept="image/*" onChange={handleUpload("date")} disabled={analyzing} hidden />
            </label>
            <label className="secondary-button upload-button">
              {dateImage ? "Replace Photo 2" : "Add Photo 2 (Optional)"}
              <input type="file" accept="image/*" onChange={handleUpload("date")} disabled={analyzing} hidden />
            </label>
            {analyzing && <div className="analysis-box" role="status"><span className="spinner"></span>{scanProgress || 'Analyzing photo...'}</div>}
            {(scanSources.product || scanSources.date) && <div className="analysis-box" role="status" style={{display:'block'}}>
              <strong>OCR engine used</strong>
              {scanSources.product && <div>Photo 1: {scanSources.product}</div>}
              {scanSources.date && <div>Photo 2: {scanSources.date}</div>}
              <small>Always verify the product and printed date before saving.</small>
            </div>}
            {form.confidence !== null && !analyzing &&
              <div className="recognition-result"><span>Fields detected (not accuracy)</span><strong>{Math.round(([Boolean(form.product.trim()),Boolean(form.date),form.category !== "Other",form.dateLabel !== "Not specified"].filter(Boolean).length / 4)*100)}%</strong></div>}

          <DateCropScanner photos={{product:image,date:dateImage}} onResult={(result) => {
            // A focused rescan only supplies date information, never an inferred product.
            // Keep barcode identification and all manually entered fields intact.
            setCropReview(result.date ? result : null); setCropConfirmed(false);
            if (result.date) { setInferredDate(result.dateYearInferred ? result.date : null); setYearConfirmed(false); }
            if (result.date && !manuallyEditedRef.current.has('date')) {
              setForm(current => ({...current, date:result.date,
                dateLabel: manuallyEditedRef.current.has('dateLabel') ? current.dateLabel : (result.dateLabel || 'Not specified')}));
            }
            setRawText(current => `${current}\n\nENHANCED DATE CROP\n${result.rawText || '(no text)'}`);
            setMessage(result.date ? 'Enhanced OCR found a possible date. You must confirm the printed year and date order before saving.' : 'Enhanced OCR could not confirm a full date. Enter it manually if needed.');
          }} />

          {/* Barcode identification complements, but does not replace, expiration-date OCR. */}
          <div id="smartpantry-auto-barcode-reader" className="barcode-auto-reader" aria-hidden="true" />
          <div className="barcode-panel">
            <strong>Barcode lookup (optional)</strong>
            <p>Uploaded photos are automatically checked for UPC/EAN barcodes. You can also scan or enter one manually. Expiration dates still come from your photos.</p>
            {autoBarcodeStatus && <p role="status" className="barcode-message">{autoBarcodeStatus}</p>}
            <div className="barcode-input-row">
              <input ref={barcodeInputRef} aria-label="Product barcode" inputMode="numeric" placeholder="Enter 8–14 digit barcode" value={barcodeInput} onChange={e => setBarcodeInput(e.target.value)} />
              <button type="button" className="secondary-button" disabled={barcodeBusy} onClick={() => applyBarcode(barcodeInput)}>Look up</button>
            </div>
            <div className="barcode-actions">
              <label className="secondary-button barcode-file-button">Scan barcode photo<input type="file" accept="image/*" onChange={scanBarcodeFile} disabled={barcodeBusy || cameraActive} hidden /></label>
              <button type="button" className="secondary-button" disabled={barcodeBusy} onClick={cameraActive ? stopCamera : startCamera}>{cameraActive ? 'Stop camera' : 'Scan with camera'}</button>
            </div>
            <div id="smartpantry-barcode-reader" className="barcode-reader" />
            {barcodeMessage && <p role="status" className="barcode-message">{barcodeMessage}</p>}
            {barcodeInfo && <p className="barcode-message">Found in Open Food Facts. Product and category were suggested; please confirm.</p>}
          </div>

          </div>
          {/* FORM SECTION */}
          <div className="form-fields">

            {visualStatus && <div className="visual-recognition" role="status">
              <strong>Visual grocery recognition</strong>
              <p>{visualStatus}</p>
              {visualCandidate && <button type="button" className="secondary-button" onClick={() => applyVisualSuggestion(visualCandidate)}>
                Use {visualCandidate.product} · {visualCandidate.category} · {visualCandidate.location}
              </button>}
              <small>Image classification is experimental. It cannot reliably identify brands and may mistake similar foods.</small>
            </div>}
            {/* PRODUCT */}
            <div className="field full">
              <label>
                Product Name
              </label>

              <input
                name="product"
                value={form.product}
                onChange={handleChange}
                placeholder="Example: Milk"
                disabled={analyzing}
              />
            </div>

            <div className="form-grid">

              {/* EXPIRATION DATE */}
              <div className="field">
                <label>
                  Expiration Date
                </label>

                <input
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={handleChange}
                  disabled={analyzing}
                />
              </div>

              {/* DATE LABEL */}
              <div className="field">
                <label>
                  Date Label
                </label>

                <select
                  name="dateLabel"
                  value={form.dateLabel}
                  onChange={handleChange}
                  disabled={analyzing}
                >
                  <option>Not specified</option>
                  <option>
                    Best By
                  </option>

                  <option>
                    Use By
                  </option>

                  <option>
                    Sell By
                  </option>

                  <option>
                    Expiration
                  </option>
                </select>
              </div>

              {/* LOCATION */}
              <div className="field">
                <label>
                  Storage Location
                </label>

                <select
                  name="location"
                  value={form.location}
                  onChange={handleChange}
                  disabled={analyzing}
                >
                  <option>
                    Fridge
                  </option>

                  <option>
                    Freezer
                  </option>

                  <option>
                    Pantry
                  </option>

                  <option>
                    Cabinet
                  </option>

                  <option>
                    Counter
                  </option>
                </select>
              </div>

              {/* CATEGORY */}
              <div className="field">
                <label>
                  Category
                </label>

                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  disabled={analyzing}
                >
                  <option>
                    Dairy
                  </option>

                  <option>
                    Produce
                  </option>

                  <option>
                    Meat
                  </option>

                  <option>
                    Frozen
                  </option>

                  <option>
                    Bakery
                  </option>

                  <option>
                    Beverage
                  </option>

                  <option>
                    Snacks
                  </option>
                  <option>
                    Spreads
                  </option>
                  <option>
                    Other
                  </option>
                </select>
              </div>

              {/* QUANTITY */}
              <div className="field">
                <label>
                  Quantity
                </label>

                <input
                  type="number"
                  min="1"
                  max="99"
                  name="quantity"
                  value={form.quantity}
                  onChange={handleChange}
                  disabled={analyzing}
                />
              </div>
            </div>

            {/* STATUS MESSAGE */}
            {message && (
              <div className="form-message">
                {message}
              </div>
            )}

            {inferredDate && form.date === inferredDate && (
              <div className="ocr-review-warning" role="group" aria-label="Confirm inferred expiration year">
                <strong>Year not visible in the photo.</strong> Suggested date: {form.date}.
                This uses the current calendar year as a suggestion, not a verified package year.
                <label style={{display:'block',marginTop:8}}>
                  <input type="checkbox" checked={yearConfirmed} onChange={e=>setYearConfirmed(e.target.checked)} />
                  {' '}I checked the package and confirm this year is correct.
                </label>
              </div>
            )}
            {cropReview && form.date === cropReview.date && (
              <div className="ocr-review-warning" role="group" aria-label="Verify enhanced OCR date">
                <strong>Confirm printed date: {cropReview.date}</strong>
                <p>Multiple OCR passes can repeat the same mistake. Check every digit on the package, especially the year and whether the date is month-first or day-first.</p>
                {cropReview.ocrDisagreement && <p>OCR readings disagree. Review the candidates below.</p>}
                {cropReview.dateVerification?.choices?.length > 0 && <div>Other OCR readings: {cropReview.dateVerification.choices.map(x=>`${x.date} (${x.passes} pass${x.passes===1?'':'es'})`).join('; ')}</div>}
                <label style={{display:'block',marginTop:8}}><input type="checkbox" checked={cropConfirmed} onChange={e=>setCropConfirmed(e.target.checked)} />{' '}I checked the physical package and confirm this complete date and its order.</label>
              </div>
            )}
            {mergedReview.dateNeedsReview && (
              <p className="ocr-review-warning">⚠️ Check the expiration date and its label carefully. OCR found a date but could not fully verify it.</p>
            )}
            {mergedReview.dateCandidates?.length > 1 && (
              <details className="ocr-details">
                <summary>Review detected date candidates</summary>
                <ul>{mergedReview.dateCandidates.map((candidate, index) =>
                  <li key={index}>{candidate.date} — {candidate.raw} {candidate.needsReview ? "(review)" : ""}</li>
                )}</ul>
              </details>
            )}
            {/* OCR DEBUG INFORMATION */}
            {rawText && (
              <details className="ocr-details">
                <summary>
                  View detected OCR text
                </summary>

                <pre>
                  {rawText}
                </pre>
              </details>
            )}

            {/* BUTTONS */}
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={onCancel}
                disabled={analyzing}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={analyzing}
              >
                {analyzing
                  ? "Analyzing..."
                  : editItem
                  ? "Save Changes"
                  : "Save to Pantry"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}
