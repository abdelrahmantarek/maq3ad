/**
 * One bit per seat, as the server sends availability: seat i is bit `i & 7` of
 * byte `i >> 3`, least significant bit first, and the bytes are base64.
 */
export function decodeSeats(base64: string, seatCount: number): Uint8Array {
  const bytes = atob(base64);
  if (bytes.length < Math.ceil(seatCount / 8)) throw new Error('Seat availability is shorter than the stadium');
  const seats = new Uint8Array(seatCount);
  for (let i = 0; i < seatCount; i++) seats[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return seats;
}

export function encodeSeats(taken: (seat: number) => boolean, seatCount: number): string {
  const bytes = new Uint8Array(Math.ceil(seatCount / 8));
  for (let i = 0; i < seatCount; i++) if (taken(i)) bytes[i >> 3] |= 1 << (i & 7);
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
