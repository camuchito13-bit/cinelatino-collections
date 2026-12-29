const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");

const PORT = Number(process.env.PORT || 7000);
const BASE = "https://api.themoviedb.org/3";
const IMAGE = "https://image.tmdb.org/t/p/";
const CACHE_TTL = 10 * 60 * 1000;
const cache = new Map();

const MOVIE_GENRES = [
  ["accion", "Acción", 28], ["aventura", "Aventura", 12],
  ["animacion", "Animación", 16], ["comedia", "Comedia", 35],
  ["crimen", "Crimen", 80], ["documental", "Documentales", 99],
  ["drama", "Drama", 18], ["familia", "Familia", 10751],
  ["fantasia", "Fantasía", 14], ["misterio", "Misterio", 9648],
  ["romance", "Romance", 10749], ["ciencia-ficcion", "Ciencia ficción", 878],
  ["terror", "Terror", 27], ["suspenso", "Suspenso", 53], ["western", "Western", 37]
];

const SERIES_GENRES = [
  ["accion", "Acción y aventura", 10759], ["animacion", "Animación", 16],
  ["comedia", "Comedia", 35], ["crimen", "Crimen", 80],
  ["documental", "Documentales", 99], ["drama", "Drama", 18],
  ["familia", "Familia", 10751], ["misterio", "Misterio", 9648],
  ["ciencia-ficcion", "Ciencia ficción y fantasía", 10765],
  ["reality", "Reality", 10764], ["war", "Guerra y política", 10768],
  ["western", "Western", 37]
];

const SAGAS = [
  ["harry-potter", "Harry Potter"], ["lord-of-the-rings", "El Señor de los Anillos"],
  ["hobbit", "El Hobbit"], ["star-wars", "Star Wars"],
  ["fast-furious", "Rápidos y Furiosos"], ["jurassic-park", "Jurassic Park"],
  ["transformers", "Transformers"], ["mission-impossible", "Misión Imposible"],
  ["john-wick", "John Wick"], ["pirates", "Piratas del Caribe"],
  ["marvel", "Universo Marvel"], ["dc", "Universo DC"]
];

const CATALOGS = [
  ...[
    ["peliculas-populares", "Películas populares"],
    ["peliculas-estrenos", "Estrenos en cines"],
    ["peliculas-mejor-valoradas", "Películas mejor valoradas"],
    ["peliculas-proximamente", "Próximamente"]
  ].map(([id, name]) => ({ type: "movie", id, name })),
  ...MOVIE_GENRES.map(([id, name]) => ({ type: "movie", id: "genero-" + id, name: "Películas: " + name })),
  ...SAGAS.map(([id, name]) => ({ type: "movie", id: "saga-" + id, name })),
  ...[
    ["series-populares", "Series populares"],
    ["series-en-emision", "Series en emisión"],
    ["series-mejor-valoradas", "Series mejor valoradas"],
    ["series-hoy", "Series que se emiten hoy"],
    ["anime", "Anime"]
  ].map(([id, name]) => ({ type: "series", id, name })),
  ...SERIES_GENRES.map(([id, name]) => ({ type: "series", id: "serie-genero-" + id, name })),
  ...[
    ["peru-popular", "Cine peruano popular"],
    ["peru-reciente", "Cine peruano reciente"],
    ["peru-mejor-valoradas", "Cine peruano mejor valorado"],
    ["peru-terror", "Cine peruano: terror"],
    ["peru-comedia", "Cine peruano: comedia"],
    ["peru-drama", "Cine peruano: drama"],
    ["peru-documentales", "Cine peruano: documentales"],
    ["peru-1970", "Cine peruano: década de 1970"],
    ["peru-1980", "Cine peruano: década de 1980"],
    ["peru-1990", "Cine peruano: década de 1990"],
    ["peru-2000", "Cine peruano: década de 2000"],
    ["peru-2010", "Cine peruano: década de 2010"],
    ["peru-2020", "Cine peruano: década de 2020"]
  ].map(([id, name]) => ({ type: "movie", id, name }))
];

const manifest = {
  id: "org.cinelatino.collections",
  version: "1.0.0",
  name: "CineLatino Collections",
  description: "Catálogos en español de películas, series, sagas y cine peruano. Configura tu propia clave de TMDB.",
  resources: ["catalog", "meta"],
  types: ["movie", "series"],
  idPrefixes: ["tmdb:"],
  catalogs: CATALOGS,
  behaviorHints: {
    configurable: true,
    configurationRequired: true
  },
  config: [
    {
      key: "tmdb_api_key",
      type: "password",
      title: "Clave de TMDB (API v3 o token v4)",
      required: true,
      description: "Introduce tu clave API v3 de TMDB. Se utiliza para consultar los catálogos."
    },
    {
      key: "mdblist_api_key",
      type: "password",
      title: "MDBList API Key (opcional)",
      required: false,
      description: "Opcional: añade puntuaciones adicionales de MDBList cuando estén disponibles."
    }
  ]
};

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry || entry.expires < Date.now()) return null;
  return entry.value;
}
function cacheSet(key, value) {
  cache.set(key, { value, expires: Date.now() + CACHE_TTL });
  return value;
}

async function tmdb(path, params = {}, config = {}) {
  const key = String(config.tmdb_api_key || "").trim();
  if (!key) throw new Error("Falta configurar la clave API de TMDB en los ajustes del complemento.");
  const query = new URLSearchParams({ language: "es-MX", ...params });
  const url = new URL(BASE + path);
  for (const [k, v] of query) url.searchParams.set(k, v);
  const headers = { accept: "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
  else url.searchParams.set("api_key", key);

  const cacheUrl = new URL(url.toString());
  cacheUrl.searchParams.delete("api_key");
  const cacheKey = cacheUrl.toString();
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("TMDB respondió " + response.status + ": " + detail.slice(0, 180));
  }
  return cacheSet(cacheKey, await response.json());
}

function image(path, size = "w500") {
  return path ? IMAGE + size + path : null;
}

function toMeta(item, type) {
  const date = type === "movie" ? item.release_date : item.first_air_date;
  const title = item.title || item.name || "Sin título";
  return {
    id: "tmdb:" + item.id,
    type,
    name: title,
    poster: image(item.poster_path),
    background: image(item.backdrop_path, "w1280"),
    description: item.overview || "Sin sinopsis disponible.",
    releaseInfo: date ? date.slice(0, 4) : undefined,
    imdbRating: item.vote_average ? String(Number(item.vote_average).toFixed(1)) : undefined,
    genres: item.genre_ids || undefined
  };
}

function dateRange(decade) {
  const start = Number(decade);
  return { "primary_release_date.gte": start + "-01-01", "primary_release_date.lte": (start + 9) + "-12-31" };
}

async function discoverPeru(id, config, extra = {}) {
  const params = { with_origin_country: "PE", sort_by: "popularity.desc", ...extra };
  if (id === "peru-reciente") params.sort_by = "primary_release_date.desc";
  if (id === "peru-mejor-valoradas") params.sort_by = "vote_average.desc";
  if (id === "peru-terror") params.with_genres = "27";
  if (id === "peru-comedia") params.with_genres = "35";
  if (id === "peru-drama") params.with_genres = "18";
  if (id === "peru-documentales") params.with_genres = "99";
  const decade = id.match(/^peru-(1970|1980|1990|2000|2010|2020)$/);
  if (decade) Object.assign(params, dateRange(decade[1]));
  return tmdb("/discover/movie", params, config);
}

async function findSagaCollection(name, config) {
  const data = await tmdb("/search/collection", { query: name }, config);
  const collections = data.results || [];
  if (!collections.length) return null;
  const normalized = name.toLowerCase();
  return collections.find(c => (c.name || "").toLowerCase().includes(normalized)) || collections[0];
}

async function catalogHandler({ type, id, extra = {}, config = {} }) {
  const page = Math.max(1, Math.min(500, Number(extra.skip || 0) / 20 + 1));
  const pageParam = { page: String(Math.floor(page)) };
  let data;

  if (id.startsWith("saga-")) {
    const saga = SAGAS.find(([slug]) => id === "saga-" + slug);
    if (!saga) return { metas: [] };
    const collection = await findSagaCollection(saga[1], config);
    if (!collection) return { metas: [] };
    const details = await tmdb("/collection/" + collection.id, {}, config);
    const movies = (details.parts || []).slice().sort((a, b) =>
      String(a.release_date || "9999").localeCompare(String(b.release_date || "9999"))
    );
    return { metas: movies.slice(Number(extra.skip || 0), Number(extra.skip || 0) + 20).map(m => toMeta(m, "movie")) };
  }

  if (id.startsWith("genero-")) {
    const genre = MOVIE_GENRES.find(([slug]) => id === "genero-" + slug);
    if (!genre) return { metas: [] };
    data = await tmdb("/discover/movie", { ...pageParam, with_genres: String(genre[2]), sort_by: "popularity.desc" }, config);
  } else if (id.startsWith("serie-genero-")) {
    const genre = SERIES_GENRES.find(([slug]) => id === "serie-genero-" + slug);
    if (!genre) return { metas: [] };
    data = await tmdb("/discover/tv", { ...pageParam, with_genres: String(genre[2]), sort_by: "popularity.desc" }, config);
  } else if (id === "anime") {
    data = await tmdb("/discover/tv", { ...pageParam, with_genres: "16", with_original_language: "ja", sort_by: "popularity.desc" }, config);
  } else if (id.startsWith("peru-")) {
    data = await discoverPeru(id, config, pageParam);
  } else {
    const routes = {
      "peliculas-populares": ["/movie/popular", "movie"],
      "peliculas-estrenos": ["/movie/now_playing", "movie"],
      "peliculas-mejor-valoradas": ["/movie/top_rated", "movie"],
      "peliculas-proximamente": ["/movie/upcoming", "movie"],
      "series-populares": ["/tv/popular", "tv"],
      "series-en-emision": ["/tv/on_the_air", "tv"],
      "series-mejor-valoradas": ["/tv/top_rated", "tv"],
      "series-hoy": ["/tv/airing_today", "tv"]
    };
    const route = routes[id];
    if (!route) return { metas: [] };
    data = await tmdb(route[0], pageParam, config);
  }

  const resultType = type === "series" ? "series" : "movie";
  return { metas: (data.results || []).map(item => toMeta(item, resultType)) };
}

function trailerRank(video) {
  if (video.site !== "YouTube" || video.type !== "Trailer") return 0;
  let score = 1;
  if (video.official) score += 5;
  if (video.iso_639_1 === "es") score += 10;
  if (video.iso_639_1 === "en") score += 2;
  return score;
}

async function metaHandler({ type, id, config = {} }) {
  const tmdbId = String(id || "").replace(/^tmdb:/, "");
  if (!/^\d+$/.test(tmdbId)) return { meta: null };
  const endpoint = type === "series" ? "/tv/" : "/movie/";
  const [details, videos] = await Promise.all([
    tmdb(endpoint + tmdbId, {}, config),
    tmdb(endpoint + tmdbId + "/videos", {}, config).catch(() => ({ results: [] }))
  ]);
  const allVideos = videos.results || [];
  const youtubeTrailers = allVideos.filter(v => v.site === "YouTube" && v.type === "Trailer");
  const best = youtubeTrailers.slice().sort((a, b) => trailerRank(b) - trailerRank(a))[0];
  const release = details.release_date || details.first_air_date;
  const meta = {
    id: "tmdb:" + details.id,
    type,
    name: details.title || details.name,
    poster: image(details.poster_path),
    background: image(details.backdrop_path, "w1280"),
    description: details.overview || "Sin sinopsis disponible.",
    releaseInfo: release ? release.slice(0, 4) : undefined,
    runtime: details.runtime || (details.episode_run_time || [])[0],
    imdbRating: details.vote_average ? String(Number(details.vote_average).toFixed(1)) : undefined,
    genres: (details.genres || []).map(g => g.name),
    country: (details.production_countries || details.origin_country || []).map(c => c.name || c),
    videos: allVideos.filter(v => v.site === "YouTube").map(v => ({
      id: v.key,
      title: v.name,
      released: v.published_at,
      thumbnail: "https://img.youtube.com/vi/" + v.key + "/hqdefault.jpg"
    }))
  };
  if (best) meta.trailer = { source: best.key, type: "youtube" };
  return { meta };
}

const builder = new addonBuilder(manifest);
builder.defineCatalogHandler(catalogHandler);
builder.defineMetaHandler(metaHandler);

serveHTTP(builder.getInterface(), { port: PORT });
console.log("CineLatino Collections escuchando en el puerto " + PORT);
