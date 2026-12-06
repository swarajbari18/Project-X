/**
 * RS3-a sample path: a Tend-shaped product module scanned by the gate. It must
 * never import the run store; piece 7 wires real logging.
 */
export function practice_situation_handler_returns_acknowledgement_only(
  situation_label: string,
): { outcome: "ok"; situation_label: string } {
  return { outcome: "ok", situation_label };
}