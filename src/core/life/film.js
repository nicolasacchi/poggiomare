// D - Film della città (docs/VITA.md, 7). Pure codec, used by the worker that writes and by the page that shows: it only reads the game, and never draws a number from it.
// The file and its safety are in server/film.mjs.
export const ready = false;
/** A whole picture of today, in names: Uint8Array. The first record of every reel, and again when changes would no longer follow (another version, a wider land). */
export function picture(game) { return null; }
/**
 * What has changed since `last`, the memory of this recorder (undefined at the start and whenever the city has been opened again: then it has to be a whole picture).
 * A generator, driven a few milliseconds at a time between one day and the next (server/city.mjs), so it must yield about every 4000 tiles.
 * Its value: { bytes, whole, last }, or null when there is nothing to write. whole: it stands alone.
 */
export function* record(game, last, headlines) { return null; }
/** Reads a reel: [{ day, whole, bytes }] -> an object the viewer walks (duration, seek(day), frame). */
export function reel(frames) { return null; }
/** Which records to give up when the file is too large: the older the sparser. Returns the frames to keep, some of them made anew. */
export function thin(frames, most) { return frames; }
