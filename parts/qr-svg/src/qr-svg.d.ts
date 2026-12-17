/** Error-correction level: L ~7%, M ~15%, Q ~25%, H ~30% of modules recoverable. */
export type Ecc = 'L' | 'M' | 'Q' | 'H';
export interface QrOptions {
  /** 6 hex digits, with or without "#". Default "#44546a". */
  color?: string;
  /** Leave a centred hole and an empty <image id="qr-logo"> (none from QR version 7). */
  logo?: boolean;
  /** Default "Q". A level below eccFloor() is drawn: warn the person. */
  ecc?: Ecc;
}
export const QR_MAX_CHARS: 1200;
export const QR_DEFAULT_COLOR: '#44546a';
/** "#rrggbb" for 6 hex digits with or without "#", else null. */
export function hexColor(value: unknown): string | null;
/** WCAG contrast ratio on white (1 to 21), or null if not a colour code. Warn below 3. */
export function contrastOnWhite(value: unknown): number | null;
/** The lowest safe level: "M" without a logo, "Q" with one. */
export function eccFloor(options?: { logo?: boolean }): Ecc;
/** The SVG string. Throws RangeError (text) or TypeError (color, ecc). */
export function qrSvg(text: string, options?: QrOptions): string;
/** Browser only: a PNG of a qrSvg() SVG (string or outerHTML). Throws RangeError if the device cannot make a canvas this big, TypeError for another SVG or a logo that is not a data: URL, Error outside a browser. */
export function qrPng(svg: string, size: number): Promise<Blob>;
