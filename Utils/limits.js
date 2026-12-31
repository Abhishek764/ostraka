// The contract refuses anything longer. It counts bytes, and a character takes at most three
// for each unit of JavaScript length: 40 fit its 120 bytes for a name, 160 its 480 for a bio.
export const MAX_NAME_LENGTH = 40;
export const MAX_BIO_LENGTH = 160;
export const MAX_MESSAGE_BYTES = 3000;

export const byteLength = (text) => new TextEncoder().encode(text).length;
