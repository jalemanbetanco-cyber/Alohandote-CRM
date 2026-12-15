import React, { useState } from "react";
import { CAR_GUIDE_POLICY_METADATA, carGuidePolicyPdf, isCarGuidePolicyPdfUrl } from "./carGuide.mjs";

export function CarGuidePolicy({ url, instructions, downloadStarted, onDownload }) {
  const [policy, setPolicy] = useState(null);
  const [openFilePicker, setOpenFilePicker] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const hasPdf = isCarGuidePolicyPdfUrl(url);

  const prepareFile = async (blob) => {
    await carGuidePolicyPdf(blob);
    setPolicy(new File([blob], "Poliza-Alohandote.pdf", {type:CAR_GUIDE_POLICY_METADATA.contentType}));
    setOpenFilePicker(false);
    setNotice("PDF listo. Pulsa «Compartir por WhatsApp» para elegir el contacto.");
  };

  const selectDownloadedFile = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      await prepareFile(file);
    } catch (error) {
      setNotice(error.message);
    }
  };

  const share = async () => {
    if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
      setNotice("Abre WhatsApp y adjunta el PDF de tu carpeta Descargas.");
      return;
    }
    if (!policy) {
      setBusy(true);
      try {
        const response = await fetch(url, {credentials:"omit"});
        if (!response.ok) throw new Error("No se pudo leer el PDF.");
        await prepareFile(await response.blob());
      } catch {
        setOpenFilePicker(true);
        setNotice("Selecciona el PDF de tu carpeta Descargas para compartirlo.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const data = {files:[policy]};
    if (!navigator.canShare(data)) {
      setNotice("Abre WhatsApp y adjunta el PDF de tu carpeta Descargas.");
      return;
    }
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== "AbortError") setNotice("Abre WhatsApp y adjunta el PDF de tu carpeta Descargas.");
    }
  };

  const hasDetails = instructions || !hasPdf || downloadStarted || busy || notice;
  return <section className="dg-car-assistance-card" aria-label="Póliza de seguro">
    <div className="dg-car-assistance-row">
      <h2 className="dg-car-assistance-title"><span className="dg-car-assistance-icon" aria-hidden="true">🛡️</span>Póliza de seguro</h2>
      {hasPdf && <a className="dg-button dg-primary" href={url} target="_blank" rel="noopener noreferrer"
        download="Poliza-Alohandote.pdf" onClick={onDownload}>Descargar</a>}
    </div>
    {hasDetails && <div className="dg-car-assistance-body">
      {instructions && <p className="dg-preline">{instructions}</p>}
      {!hasPdf && (url
        ? <a className="dg-button" href={url} target="_blank" rel="noopener noreferrer">Consultar ficha de asistencia</a>
        : <p>Póliza pendiente. Puedes solicitarla desde el menú WhatsApp.</p>)}
      {downloadStarted && <div className="dg-car-actions">
        <button className="dg-button" type="button" disabled={busy} onClick={share}>Compartir por WhatsApp</button>
        {openFilePicker && <label className="dg-button dg-car-file">Seleccionar PDF descargado
          <input type="file" accept=".pdf,application/pdf" onChange={selectDownloadedFile} />
        </label>}
      </div>}
      {(busy || notice) && <p role="status" aria-live="polite">{busy ? "Preparando PDF…" : notice}</p>}
    </div>}
  </section>;
}
