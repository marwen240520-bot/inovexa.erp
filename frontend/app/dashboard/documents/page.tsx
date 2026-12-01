"use client";
// /dashboard/documents : les factures, première page du module Factures & devis.
// Les autres types de documents ont chacun leur page (/dashboard/documents/quotes, /delivery-notes…, voir lib/moduleNav.ts).
// Les anciennes adresses /dashboard/documents?type=quote… mènent à la page du type.
import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loading } from "@/components/erp/kit";
import { DOCUMENT_LIST_PATHS, documentListPath } from "@/lib/moduleNav";
import DocumentsList from "./DocumentsList";

function InvoicesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const type = params.get("type");
  // Ancienne adresse d'un autre type : on va sur sa page (un type inconnu reste sur les factures).
  const target = type ? documentListPath(type) : null;
  const leaving = !!target && target !== DOCUMENT_LIST_PATHS.invoice;
  useEffect(() => {
    if (leaving && target) router.replace(target);
  }, [leaving, target, router]);
  if (leaving) return <Loading />;
  return <DocumentsList type="invoice" />;
}

export default function DocumentsPage() {
  return <Suspense fallback={<Loading />}><InvoicesPage /></Suspense>;
}
