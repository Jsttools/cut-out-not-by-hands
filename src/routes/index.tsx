import { createFileRoute } from "@tanstack/react-router";
import { ImmenseGame } from "@/components/immense-game";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <ImmenseGame />;
}
