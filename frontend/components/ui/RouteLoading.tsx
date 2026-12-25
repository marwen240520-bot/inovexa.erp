import Spinner from "@/components/ui/Spinner";

/**
 * Écran de chargement des écrans PRIVÉS de l'ERP (connexion, inscription, configuration, compte, administration, espace transporteur) :
 * le spinner unique de l'application. Chaque dossier privé l'importe dans son propre « loading.tsx » (le tableau de bord a le sien).
 *
 * Il n'est volontairement PLUS posé à la racine de l'application (app/loading.tsx, supprimé en v16) : à la racine, il enveloppait aussi les
 * pages publiques du site, dont le contenu arrivait alors dans un bloc « hidden » que Next affiche par un script placé APRÈS tout le bloc
 * (lent sur mobile : la page « Produits » avait un LCP de 4,2 s) et que les robots sans JavaScript ne lisent pas. Sans écran de chargement, une
 * page publique est envoyée dans l'ordre normal du document. Voir docs/SEO.md (décision 8, réglée en v16).
 */
export default function RouteLoading() {
  return <Spinner fullScreen />;
}
