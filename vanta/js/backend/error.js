/** Something the player should be told, with any extra facts the page can act on. */
export class ApiError extends Error {
  constructor(message, info = {}) {
    super(message);
    Object.assign(this, info);
  }
}
