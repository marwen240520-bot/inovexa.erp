// components/site/JsonLd.tsx
// Données structurées d'une page publique : <script type="application/ld+json">. Composant serveur.
// Un bloc de données n'est pas un script exécutable : la politique CSP (nonce) ne s'y applique pas.
export default function JsonLd({ data }: { data: object }) {
  // « < » échappé : le JSON ne peut pas refermer la balise <script>.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
