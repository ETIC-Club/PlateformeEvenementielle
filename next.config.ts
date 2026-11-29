import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `cacheComponents` (cache partiel) est volontairement désactivé : rendu dynamique classique,
  // plus simple pour toute l'équipe (cookies()/headers() utilisables sans <Suspense>).

  // Développement uniquement : autorise les tunnels HTTPS (tester le scan caméra sur téléphone).
  // Sans cela, `next dev` bloque (403) les ressources demandées depuis l'adresse du tunnel.
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
