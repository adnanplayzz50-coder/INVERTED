import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const BASE = "https://vidsrc.sh";
const validId = (value: unknown): value is string =>
  typeof value === "string" && (/^tt\d{5,12}$/.test(value) || /^\d{1,12}$/.test(value));

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type") || "movie";
  const page = Number(params.get("page") || "1");
  if (type !== "movie" && type !== "tv") {
    return NextResponse.json({ error: "Choose movie or tv." }, { status: 400 });
  }
  if (!Number.isInteger(page) || page < 1 || page > 10000) {
    return NextResponse.json({ error: "Page must be a positive integer." }, { status: 400 });
  }

  const path = type === "movie"
    ? `/movies/latest/page-${page}.json`
    : `/tvshows/latest/page-${page}.json`;
  try {
    const response = await fetch(BASE + path, {
      headers: { Accept: "application/json" },
      next: { revalidate: 600 }
    });
    if (!response.ok) {
      return NextResponse.json({ error: `Vidsrc feed returned ${response.status}.` }, { status: 502 });
    }
    const payload = await response.json();
    const raw = Array.isArray(payload.result) ? payload.result : [];
    const results = raw.map((item: Record<string, unknown>) => ({
      imdb_id: validId(item.imdb_id) && item.imdb_id.startsWith("tt") ? item.imdb_id : undefined,
      tmdb_id: typeof item.tmdb_id === "number" || (typeof item.tmdb_id === "string" && /^\d{1,12}$/.test(item.tmdb_id)) ? String(item.tmdb_id) : undefined,
      quality: typeof item.quality === "string" ? item.quality.slice(0, 20) : undefined,
      title: typeof item.title === "string" ? item.title.slice(0, 180) : undefined
    })).filter((item: { imdb_id?: string; tmdb_id?: string }) => item.imdb_id || item.tmdb_id);
    const pages = Number.isInteger(payload.pages) && payload.pages > 0 ? payload.pages : page;
    return NextResponse.json({ type, page, pages, results }, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" }
    });
  } catch {
    return NextResponse.json({ error: "Vidsrc feed is temporarily unavailable." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const type = body.type;
    const id = body.id;
    if (type !== "movie" && type !== "tv") {
      return NextResponse.json({ error: "Choose movie or tv." }, { status: 400 });
    }
    if (!validId(id)) {
      return NextResponse.json({ error: "A valid IMDb ID or numeric TMDB ID is required." }, { status: 400 });
    }

    let path = `/embed/movie/${encodeURIComponent(id)}`;
    if (type === "tv") {
      const season = Number(body.season);
      const episode = Number(body.episode);
      if (!Number.isInteger(season) || season < 1 || season > 100 ||
          !Number.isInteger(episode) || episode < 1 || episode > 1000) {
        return NextResponse.json({ error: "Enter a valid season and episode number." }, { status: 400 });
      }
      path = `/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`;
    }

    return NextResponse.json({
      embedUrl: BASE + path,
      popupGuard: "sandbox",
      allowed: true
    }, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return NextResponse.json({ error: "Invalid player request." }, { status: 400 });
  }
}
