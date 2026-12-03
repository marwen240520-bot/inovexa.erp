"use client";
import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import DocumentEditor from "@/components/erp/DocumentEditor";
import { Loading, Page, useNotice, useRequireAuth } from "@/components/erp/kit";
import { useDocText, type DocType } from "@/lib/documentsText";

function NewDocument() {
  useRequireAuth();
  const type = useSearchParams().get("type") || "invoice";
  const [notice, notify] = useNotice();
  const L = useDocText();
  return (
    <Page title={L.newDoc[type as DocType] ?? L.newPage.fallback} subtitle={L.newPage.subtitle}>
      {notice}
      <DocumentEditor type={type} onNotify={notify} />
    </Page>
  );
}

export default function NewDocumentPage() {
  return <Suspense fallback={<Loading />}><NewDocument /></Suspense>;
}
