import { KlasflixLogo } from "@/components/ui/brand-chrome";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface px-4">
      <div className="flex items-center gap-2">
        <KlasflixLogo size="lg" />
        <span className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Leerlijn
        </span>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">In aanbouw — Fase 0</p>
    </main>
  );
}
