// app/auth/forgot-password/layout.tsx — écran privé : titre dans la langue de la personne, « noindex, nofollow » (voir lib/site/privateMetadata.ts).
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { privateMetadata } from "@/lib/site/privateMetadata";

export async function generateMetadata(): Promise<Metadata> {
  return privateMetadata("forgot-password");
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
