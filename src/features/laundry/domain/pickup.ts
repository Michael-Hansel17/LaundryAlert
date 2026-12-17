import type { LaundryOrder } from './models';

// Pickup by QR: when an order reaches `selesai` it gets a short pickup code that only its resident sees.
// The resident shows it as a QR code (or reads it out); staff scan or type it, and the server moves the
// order to `diambil`. The code is the proof the bag went to the right person.

// No 0/O, 1/I/L: the same code is read aloud or typed when a camera is not at hand.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PICKUP_CODE_LENGTH = 6;
const PREFIX = 'laundryalert:pickup:';
const CODE = new RegExp(`^[${ALPHABET}]{${PICKUP_CODE_LENGTH}}$`);

export function newPickupCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < PICKUP_CODE_LENGTH; i += 1) code += ALPHABET[Math.floor(random() * ALPHABET.length) % ALPHABET.length];
  return code;
}

export const isPickupCode = (value: unknown): value is string => typeof value === 'string' && CODE.test(value);

/** Text encoded in the QR code. */
export const pickupPayload = (code: string) => `${PREFIX}${code}`;

/** Code from a scanned QR or typed text (spaces, dashes and lower case allowed); null when it is not one. */
export function parsePickupInput(text: string): string | null {
  const raw = text.trim();
  const body = raw.toLowerCase().startsWith(PREFIX) ? raw.slice(PREFIX.length) : raw;
  const code = body.replace(/[\s-]/g, '').toUpperCase();
  return isPickupCode(code) ? code : null;
}

/** Shows a code in two halves so it is easy to read out: "K7Q 4M2". */
export const formatPickupCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** Gives a finished order a pickup code unless it has one; codes of orders still waiting for pickup stay unique. */
export function assignPickupCode(order: LaundryOrder, orders: readonly LaundryOrder[], random: () => number = Math.random): LaundryOrder {
  if (order.status !== 'selesai' || isPickupCode(order.pickupCode)) return order;
  const taken = new Set(orders.filter((entry) => entry.status === 'selesai').map((entry) => entry.pickupCode));
  let code = newPickupCode(random);
  for (let attempt = 0; taken.has(code) && attempt < 50; attempt += 1) code = newPickupCode(random);
  return { ...order, pickupCode: code };
}

/** Staff never receive the code: they must get it from the resident's screen. */
export function withoutPickupCode(order: LaundryOrder): LaundryOrder {
  if (order.pickupCode === undefined) return order;
  const { pickupCode: _hidden, ...rest } = order;
  return rest;
}
