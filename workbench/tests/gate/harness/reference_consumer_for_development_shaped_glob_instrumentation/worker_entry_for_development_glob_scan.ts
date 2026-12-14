import {
  label_for_bob_shipment,
  price_for_bloom_order,
} from "./known_watched_shop_functions";

export default {
  async fetch(): Promise<Response> {
    const total = price_for_bloom_order(2);
    const label = label_for_bob_shipment("B-1");
    return Response.json({ total, label });
  },
};
