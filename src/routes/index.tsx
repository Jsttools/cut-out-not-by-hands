import { createFileRoute } from "@tanstack/react-router";
import { ImmenseGame } from "@/components/immense-game";
import { I18nProvider } from "@/game/i18n";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <I18nProvider>
      <ImmenseGame />
    </I18nProvider>
  );
}
