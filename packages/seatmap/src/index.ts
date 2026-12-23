/**
 * The seat picker as a component. Give it an element, the stadium and the match,
 * and a `SeatSession` that knows how to reach the server:
 *
 *   const session = new SeatSession(layout.seatCount, source, { limit: 6 });
 *   const picker = mountSeatPicker(element, { session, ... });
 *   ...
 *   picker.destroy();
 *   session.close();
 *
 * The 3D code is a separate download that starts with the mount. The styles are
 * in `@maq3ad/seatmap/styles.css`.
 */
export { mountSeatPicker } from './ui/picker';
export type {
  SeatCategory,
  SeatPicker,
  SeatPickerFailure,
  SeatPickerOptions,
  SeatPickerTeam,
} from './ui/picker';
export * from './core';

/**
 * Starts downloading the 3D code before there is anything to mount, so that it arrives
 * together with the stadium's data instead of after it.
 */
export function preloadStadium(): void {
  import('./scene/StadiumScene').catch(() => undefined);
}
