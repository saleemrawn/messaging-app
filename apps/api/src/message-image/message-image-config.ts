const MAX_MESSAGE_IMAGES = 4;
const MESSAGE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
// Longest side of a stored image; larger uploads are shrunk to fit.
const MESSAGE_IMAGE_MAX_SIDE_PX = 2048;
// Every image URL issued within a window is the same. It lasts two windows
// from the start of its own, so one to two hours from when it's issued.
const MESSAGE_IMAGE_URL_WINDOW_SECONDS = 60 * 60;
const MESSAGE_IMAGE_URL_LIFETIME_SECONDS = 2 * MESSAGE_IMAGE_URL_WINDOW_SECONDS;

export {
  MAX_MESSAGE_IMAGES,
  MESSAGE_IMAGE_MAX_BYTES,
  MESSAGE_IMAGE_MAX_SIDE_PX,
  MESSAGE_IMAGE_URL_WINDOW_SECONDS,
  MESSAGE_IMAGE_URL_LIFETIME_SECONDS,
};
