"use client";
// components/setup/AvatarPicker.tsx
// Photo de profil de l'assistant de configuration : aperçu rond (initiales à défaut de photo), « Ajouter / Changer / Retirer ».
// La photo est envoyée tout de suite (POST /upload/avatar) : elle reste en place même si la personne recharge la page.
// Le serveur garde seulement un vrai fichier image (JPEG, PNG, WebP ou GIF, 5 Mo) ; ici on évite juste un envoi voué à l'échec.
import React, { useRef, useState } from "react";
import { ApiError, api, apiForm, apiUrl } from "@/lib/api";
import { avatarProblem, initialsOf } from "@/lib/setup";
import type { SetupTexts } from "@/lib/setupTexts";

interface Props {
  /** Nom saisi : sert aux initiales de la pastille. */
  name: string;
  /** Adresse de la photo (« /uploads/avatars/… » ou adresse complète), ou null. */
  url: string | null;
  texts: SetupTexts;
  disabled?: boolean;
  onChange: (url: string | null) => void;
}

/** Adresse affichable d'une photo : celle de l'API pour un chemin relatif. */
export const avatarSrc = (url: string | null, version?: number) => {
  if (!url) return null;
  const full = /^https?:\/\//i.test(url) ? url : apiUrl(url);
  return version ? `${full}${full.includes("?") ? "&" : "?"}v=${version}` : full;
};

export default function AvatarPicker({ name, url, texts, disabled = false, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const refused = avatarProblem(file);
    if (refused) { setError(refused === "badType" ? texts.photoBadType : texts.photoTooBig); return; }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiForm<{ url?: string; avatar?: string }>("/upload/avatar", form);
      const next = res.url || (res.avatar ? `/uploads/avatars/${res.avatar}` : null);
      if (!next) throw new Error("empty");
      setVersion(Date.now());
      onChange(next);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 && err.message ? err.message : texts.photoFailed);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/upload/avatar", { method: "DELETE" });
      onChange(null);
    } catch {
      setError(texts.photoFailed);
    } finally {
      setBusy(false);
    }
  };

  const src = avatarSrc(url, version);
  return (
    <div className="su-avatar">
      <div className="su-avatar-pic" data-testid="setup-avatar">
        {src ? <img src={src} alt="" width={84} height={84} /> : <span aria-hidden="true">{initialsOf(name)}</span>}
        {busy ? <span className="su-avatar-busy"><span className="lg-spinner" aria-hidden="true" /></span> : null}
      </div>
      <div className="su-avatar-body">
        <span className="su-avatar-title" id="su-avatar-title">{texts.photoLabel}</span>
        <span className="su-avatar-hint" id="su-avatar-hint">{busy ? texts.photoUploading : texts.photoHint}</span>
        <div className="su-avatar-actions">
          <button type="button" className="su-pill" onClick={() => input.current?.click()} disabled={busy || disabled} aria-describedby="su-avatar-hint">
            {url ? texts.photoChange : texts.photoAdd}
          </button>
          {url ? <button type="button" className="lg-linkbtn" onClick={remove} disabled={busy || disabled}>{texts.photoRemove}</button> : null}
        </div>
        {error ? <p className="su-avatar-error" role="alert">{error}</p> : null}
        <input ref={input} id="su-avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pick} aria-labelledby="su-avatar-title" />
      </div>
    </div>
  );
}
