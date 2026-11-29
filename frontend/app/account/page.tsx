// app/account/page.tsx — page « Mon compte » hors de l'ERP.
// C'est ici qu'arrive un compte dont l'accès est fermé (suspendu ou fermé par l'administrateur) : il voit pourquoi et
// comment joindre le support. Inovexa ERP est gratuit : il n'y a jamais rien à payer. Ses données sont conservées.
import AccountScreen from "@/components/account/AccountScreen";

export default function AccountPage() {
  return <AccountScreen standalone />;
}
