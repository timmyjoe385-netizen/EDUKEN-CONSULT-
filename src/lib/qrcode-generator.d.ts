type QRErrorCorrectionLevel = "L" | "M" | "Q" | "H";
type QRMode = "Numeric" | "Alphanumeric" | "Byte" | "Kanji";
interface QRCode {
  addData(data: string, mode?: QRMode): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, col: number): boolean;
  createDataURL(cellSize?: number, margin?: number): string;
}
declare const qrcode: (typeNumber: number, errorCorrectionLevel: QRErrorCorrectionLevel) => QRCode;
export default qrcode;
