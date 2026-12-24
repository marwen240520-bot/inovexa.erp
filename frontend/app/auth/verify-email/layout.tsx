// app/auth/verify-email/layout.tsx — écran privé : titre dans la langue de la personne, « noindex, nofollow » (voir lib/site/privateMetadata.ts).
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { privateMetadata } from "@/lib/site/privateMetadata";

export async function generateMetadata(): Promise<Metadata> {
  return privateMetadata("verify-email");
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
