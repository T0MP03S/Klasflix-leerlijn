// Client-veilige slug/label helpers (geen Node-afhankelijkheden).

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " en ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function humanize(slug: string): string {
  const cleaned = slug.replace(/-/g, " ").replace(/\s+en\s+/g, " & ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
