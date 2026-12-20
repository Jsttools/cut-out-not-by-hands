import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { ImmenseGame } from "@/components/immense-game";
import { I18nProvider } from "@/game/i18n";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <I18nProvider>
        <ImmenseGame />
      </I18nProvider>
    </StrictMode>,
  );
}
