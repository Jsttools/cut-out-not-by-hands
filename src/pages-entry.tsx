import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { ImmenseGame } from "@/components/immense-game";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ImmenseGame />
    </StrictMode>,
  );
}
