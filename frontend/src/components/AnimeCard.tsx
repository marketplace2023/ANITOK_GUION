import { Link } from "react-router-dom";
import { RiStarFill } from "react-icons/ri";
import type { Anime } from "../types";
import { CoverPreviewButton } from "./AnimeCover";

export default function AnimeCard({ anime, rank }: { anime: Anime; rank?: number }) {
  const title = anime.title.english || anime.title.romaji || anime.title.native || "Anime";
  const cover = anime.coverImage?.large || anime.coverImage?.extraLarge;
  return (
    <article className="relative min-w-0">
      <Link to={`/catalog?anime=${anime.id}`} aria-label={`Ver ficha de ${title}`}
        className="group block rounded-xl">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-panel-2">
          {cover && <img src={cover} alt="" loading="lazy" decoding="async"
            onError={(e) => { e.currentTarget.hidden = true; }}
            className="size-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.035]" />}
          {rank && <span aria-hidden="true" className="absolute left-2 top-2 rounded-md bg-overlay px-2 py-1 text-xs font-bold tabular-nums text-white">#{rank}</span>}
        </div>
        <b className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-accent-soft">{title}</b>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted tabular-nums">
          {anime.seasonYear && <span>{anime.seasonYear}</span>}
          {Boolean(anime.averageScore) && (
            <span className="flex items-center gap-1">
              <RiStarFill aria-hidden="true" className="size-3 text-amber" />
              <span className="sr-only">Puntuación </span>{((anime.averageScore ?? 0) / 10).toFixed(1)}
            </span>
          )}
        </div>
      </Link>
      <CoverPreviewButton anime={anime} className="absolute right-2 top-2 rounded-lg" />
    </article>
  );
}
