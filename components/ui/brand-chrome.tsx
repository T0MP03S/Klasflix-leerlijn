import { cn } from "@/lib/utils";

/** PO/VO merk-balk — zichtbaar op elke pagina, zelfde vloeiende gradient als de footer-balk. */
export function BrandSplitBar({ className }: { className?: string }) {
  return <div className={cn("brand-split-top", className)} aria-hidden />;
}

export function KlasflixLogo({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "text-base",
    md: "text-xl sm:text-[1.4rem]",
    lg: "text-2xl sm:text-3xl",
  };
  const dotSizes = {
    sm: "h-1 w-1",
    md: "h-1.5 w-1.5",
    lg: "h-2 w-2",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center font-display font-extrabold tracking-tight",
        sizes[size],
        className,
      )}
    >
      <span className="text-po-text">Klas</span>
      <span className="text-vo-text">flix</span>
      <span
        aria-hidden
        className={cn(
          "ml-1.5 rounded-full bg-gradient-to-r from-po-text to-vo-text",
          dotSizes[size],
        )}
      />
    </span>
  );
}
