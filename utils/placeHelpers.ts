import type { DirectusOrte, DirectusKategorie } from "@/types";
import { getMainImageUrl } from "@/lib/mediaUrls";
import { resolveMediaUri } from "@/lib/mediaCache";

export function getImageUrl(place: DirectusOrte): string | null {
  return resolveMediaUri(getMainImageUrl(place), "image");
}

export function getCategoriesFromPlace(place: DirectusOrte): DirectusKategorie[] {
  if (!place.Kategorie) return [];
  return place.Kategorie.map((k) => k.Kategorie_id).filter(Boolean) as DirectusKategorie[];
}
