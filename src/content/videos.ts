/** Narrated animated explainer videos, keyed by the learning item they belong to.
 *  Files live in public/videos/ so Next.js serves them at /videos/<file>. */
export interface VideoDef {
  /** Learning item id this video is shown on (e.g. "lld-parking-lot"). */
  id: string;
  title: string;
  /** Path under public/, e.g. "/videos/lld-parking-lot.mp4". */
  src: string;
  poster?: string;
  /** WebVTT captions, English. */
  captions?: string;
  /** Length in seconds, shown before the video loads. */
  durationSec: number;
  /** What the video walks through, shown under the player. */
  chapters: { at: number; label: string }[];
}

export const VIDEOS: VideoDef[] = [
  {
    id: "lld-parking-lot",
    title: "Parking Lot, explained",
    src: "/videos/lld-parking-lot.mp4",
    poster: "/videos/lld-parking-lot.jpg",
    captions: "/videos/lld-parking-lot.vtt",
    durationSec: 180,
    chapters: [
      { at: 0, label: "Intro" },
      { at: 13, label: "Requirements" },
      { at: 33, label: "Nouns → classes" },
      { at: 48, label: "UML" },
      { at: 67, label: "Vehicle ↔ spot fit" },
      { at: 82, label: "Allocation strategy" },
      { at: 101, label: "Pricing strategy" },
      { at: 119, label: "Full flow" },
      { at: 136, label: "Concurrency" },
      { at: 163, label: "Recap" },
    ],
  },
  {
    id: "sd-url-shortener",
    title: "URL Shortener: from scratch to production scale (full lecture)",
    src: "/videos/url-shortener.mp4",
    poster: "/videos/url-shortener.jpg",
    captions: "/videos/url-shortener.vtt",
    durationSec: 3320,
    chapters: [
      { at: 0, label: "Intro" },
      { at: 37, label: "01 · Problem" },
      { at: 234, label: "02 · Capacity" },
      { at: 453, label: "03 · API design" },
      { at: 640, label: "04 · Short codes" },
      { at: 1085, label: "05 · Database" },
      { at: 1405, label: "06 · Architecture" },
      { at: 1632, label: "07 · Caching" },
      { at: 1954, label: "08 · Scaling" },
      { at: 2192, label: "09 · Advanced" },
      { at: 2502, label: "10 · Failures" },
      { at: 2892, label: "11 · Final design" },
      { at: 3007, label: "12 · Interview Q&A" },
    ],
  },
];

export const VIDEO_BY_ITEM = new Map(VIDEOS.map((v) => [v.id, v]));
