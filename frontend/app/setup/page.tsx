// app/setup/page.tsx — assistant « Configurez votre compte » : profil, société et secteur d'un nouveau compte, avant l'ERP.
// Page privée (robots.txt l'exclut) : sans session, retour à la connexion ; compte déjà configuré, retour à son espace.
import SetupWizard from "@/components/setup/SetupWizard";

export default function SetupPage() {
  return <SetupWizard />;
}
