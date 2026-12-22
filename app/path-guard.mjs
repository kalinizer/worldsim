// The URL guard for the game:// protocol, kept apart from Electron so it can be tested with plain node.
import { join, normalize, sep } from "node:path";

/**
 * Turn the pathname of a game:// request into a file under the built page directory.
 * A malformed % escape, or anything that would leave the directory, gives null (the handler answers 404).
 * @param {string} root the built web page directory, already normalized
 * @param {string} pathname the pathname of the request url, such as "/index.html"
 * @returns {string | null} the file on disk, or null when it is not one of the game's files
 */
export function resolveGamePath(root, pathname) {
  let file;
  try {
    file = normalize(join(root, pathname === "/" ? "index.html" : decodeURIComponent(pathname)));
  } catch {
    // A broken % sequence is not a file: answer 404 instead of throwing inside the handler.
    return null;
  }
  if (!file.startsWith(root + sep)) return null;
  return file;
}
