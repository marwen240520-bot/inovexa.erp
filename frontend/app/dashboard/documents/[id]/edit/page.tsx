"use client";
import React from "react";
import { useParams } from "next/navigation";
import DocumentEditor from "@/components/erp/DocumentEditor";
import { api, ErrorBox, Loading, Page, useLoad, useNotice, useRequireAuth } from "@/components/erp/kit";
import { typeName, useDocText } from "@/lib/documentsText";

export default function EditDocumentPage() {
  useRequireAuth();
  const { id } = useParams<{ id: string }>();
  const [notice, notify] = useNotice();
  const L = useDocText();
  const doc = useLoad(() => api<any>(`/documents/${id}`), [id]);
  return (
    <Page title={doc.data ? L.editPage.title(typeName(L, doc.data.type, doc.data.typeLabel)) : L.editPage.fallback}>
      {notice}
      {doc.error && <ErrorBox message={doc.error} onRetry={doc.reload} />}
      {doc.loading && !doc.data ? <Loading /> : doc.data && (
        doc.data.allowedActions?.edit
          ? <DocumentEditor type={doc.data.type} initial={doc.data} onNotify={notify} />
          : <ErrorBox message={L.editPage.locked} />
      )}
    </Page>
  );
}
