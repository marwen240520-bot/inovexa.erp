// lib/homeApi.ts
// Appels du tableau de bord unique : indicateurs des modules ouverts et activité de la période (types et règles : lib/homeOverview.ts).
// Le serveur ne renvoie que ce que la société a ouvert et que la personne a le droit de lire ; `fresh` contourne le cache de 30 s
// (bouton « Actualiser »).
import { api } from "@/lib/api";
import type { ActivityPeriod, HomeActivity, HomeOverview } from "@/lib/homeOverview";

export const homeApi = {
  overview: (fresh = false) => api<HomeOverview>("/home/overview", { fresh }),
  activity: (period: ActivityPeriod, fresh = false) => api<HomeActivity>("/home/activity", { query: { period }, fresh }),
};
