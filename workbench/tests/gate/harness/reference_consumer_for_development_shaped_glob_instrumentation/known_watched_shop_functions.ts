/** Known exported functions the GT11 development-glob check expects to instrument. */
export function price_for_bloom_order(quantity: number): number {
  return quantity * 10;
}

export function label_for_bob_shipment(code: string): string {
  return `ship:${code}`;
}
