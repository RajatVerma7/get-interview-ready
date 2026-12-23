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
];

export const VIDEO_BY_ITEM = new Map(VIDEOS.map((v) => [v.id, v]));
