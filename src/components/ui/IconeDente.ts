import { createLucideIcon } from "lucide-react";

/**
 * Ícone de dente no mesmo estilo dos ícones do lucide
 * (o lucide não tem um dente). Usa como qualquer outro: <IconeDente className="size-4" />
 */
export const IconeDente = createLucideIcon("dente", [
  [
    "path",
    {
      d: "M7 3C4.8 3 3 4.8 3 7.3c0 2.1.8 3.6 1.5 5.2.6 1.4.8 3 1.1 4.8.3 1.7.7 3.7 2 3.7 1.4 0 1.6-2.2 2-4 .3-1.4.9-2.3 2.4-2.3s2.1.9 2.4 2.3c.4 1.8.6 4 2 4 1.3 0 1.7-2 2-3.7.3-1.8.5-3.4 1.1-4.8.7-1.6 1.5-3.1 1.5-5.2C21 4.8 19.2 3 17 3c-1.9 0-2.8 1-5 1S8.9 3 7 3Z",
      key: "dente",
    },
  ],
]);
