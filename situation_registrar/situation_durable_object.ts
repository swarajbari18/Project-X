/**
 * Situation Durable Object for the watched consumer.
 * Owns the accept_situation_write call chain — does not reimplement the four
 * Spec folders. Neighbour doors are packaging doubles until real isolates land.
 */

import {
  accept_situation_write,
  type AcceptSituationWriteResult,
  type OuterChainStepName,
} from "./accept_situation_write";
import {
  wire_situation_doors_as_named_doubles_for_watched_consumer,
  type WatchedConsumerSituationDoors,
} from "./packaging/wire_situation_doors_as_named_doubles_for_watched_consumer";
import { run_deliver_pending_notices } from "./notice_delivery/run_deliver_pending_notices";
import {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
} from "./situation_save/change_kind_hearer_map";

export type SituationWriteHttpBody = {
  raw_write: unknown;
  when?: string;
};

export type SituationWriteHttpResponse = {
  result: AcceptSituationWriteResult;
  outer_chain_steps: OuterChainStepName[];
  pending_acting_hearers_after_write: string[];
  pending_freshness_hearers_after_write: string[];
  delivery_retry_alarm_armed: boolean;
  tip_newest_version: number | null;
  person_file_version_held: number | undefined;
};

/**
 * One situation’s Durable Object: writers hit this object; it calls the outer
 * door with wired doubles and does not stitch the four Spec folders itself.
 */
export class SituationDurableObject {
  private doors: WatchedConsumerSituationDoors;

  constructor(_state: DurableObjectState, _env: unknown) {
    this.doors = wire_situation_doors_as_named_doubles_for_watched_consumer();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname.endsWith("/accept_write")) {
      return this.handle_accept_write(request);
    }

    if (request.method === "POST" && url.pathname.endsWith("/drain_pending")) {
      return this.handle_drain_pending(request);
    }

    if (request.method === "GET" && url.pathname.endsWith("/read_tip")) {
      return this.handle_read_tip(url);
    }

    if (
      request.method === "GET" &&
      url.pathname.endsWith("/read_person_file_hold")
    ) {
      return this.handle_read_person_file_hold(url);
    }

    return new Response(
      "Situation Durable Object route not found. Use /accept_write, /drain_pending, /read_tip, or /read_person_file_hold.",
      { status: 404 },
    );
  }

  private handle_accept_write(request: Request): Promise<Response> {
    return request.json().then((raw_body: unknown) => {
      const body = raw_body as SituationWriteHttpBody;
      const outer_chain_steps: OuterChainStepName[] = [];
      const result = accept_situation_write(body.raw_write, {
        tip_store: this.doors.situation_store_double,
        situation_store: this.doors.situation_store_double,
        person_file: this.doors.person_file_double,
        register: this.doors.register_double,
        hearer_doors: this.doors.hearer_doors_double,
        delivery_retry_alarm: this.doors.delivery_retry_alarm_double,
        review: this.doors.review,
        when: body.when,
        record_outer_chain_step: (step) => outer_chain_steps.push(step),
      });

      const situation_id =
        typeof body.raw_write === "object" &&
        body.raw_write !== null &&
        "situation_id" in body.raw_write
          ? String((body.raw_write as { situation_id: unknown }).situation_id)
          : "";
      const causer_person_id =
        typeof body.raw_write === "object" &&
        body.raw_write !== null &&
        "causer_person_id" in body.raw_write
          ? String(
              (body.raw_write as { causer_person_id: unknown }).causer_person_id,
            )
          : "";

      const version_number =
        result.ok &&
        "version_number" in result &&
        typeof result.version_number === "number"
          ? result.version_number
          : undefined;

      const pending_acting =
        version_number !== undefined && situation_id
          ? this.doors.situation_store_double.list_pending_acting_hearers_for_version(
              situation_id,
              version_number,
            )
          : [];
      const pending_freshness =
        version_number !== undefined && situation_id
          ? this.doors.situation_store_double.list_pending_freshness_hearers_for_version(
              situation_id,
              version_number,
            )
          : [];

      const tip =
        situation_id.length > 0
          ? this.doors.situation_store_double.read_tip_snapshot_for_situation(
              situation_id,
            )
          : null;

      const response_body: SituationWriteHttpResponse = {
        result,
        outer_chain_steps,
        pending_acting_hearers_after_write: pending_acting,
        pending_freshness_hearers_after_write: pending_freshness,
        delivery_retry_alarm_armed:
          this.doors.delivery_retry_alarm_double.delivery_retry_wake_is_armed(),
        tip_newest_version:
          tip && tip.ok ? tip.tip.newest_version : null,
        person_file_version_held:
          causer_person_id && situation_id
            ? this.doors.person_file_double.version_held_for_situation(
                causer_person_id,
                situation_id,
              )
            : undefined,
      };
      return Response.json(response_body);
    });
  }

  private handle_drain_pending(request: Request): Promise<Response> {
    return request.json().then((raw_body: unknown) => {
      const body = raw_body as { situation_id?: string };
      const situation_id = String(body.situation_id ?? "");
      if (!situation_id) {
        return new Response(
          "Drain pending needs situation_id so leftover notices can finish.",
          { status: 400 },
        );
      }
      const drain = run_deliver_pending_notices({
        situation_id,
        situation_store: this.doors.situation_store_double,
        person_file: this.doors.person_file_double,
        register: this.doors.register_double,
        hearer_doors: this.doors.hearer_doors_double,
        delivery_retry_alarm: this.doors.delivery_retry_alarm_double,
        review: this.doors.review,
      });
      const undelivered =
        this.doors.situation_store_double.list_undelivered_pending_notice_rows(
          situation_id,
        );
      const freshness_hearers = new Set([HEARER_PERSON_FILE, HEARER_REGISTER]);
      const leftover_acting_hearers = [
        ...new Set(
          undelivered
            .filter((row) => !freshness_hearers.has(row.hearer))
            .map((row) => row.hearer),
        ),
      ];
      const leftover_freshness_hearers = [
        ...new Set(
          undelivered
            .filter((row) => freshness_hearers.has(row.hearer))
            .map((row) => row.hearer),
        ),
      ];
      return Response.json({
        drain,
        delivery_retry_alarm_armed:
          this.doors.delivery_retry_alarm_double.delivery_retry_wake_is_armed(),
        undelivered_pending_count: undelivered.length,
        leftover_acting_hearers,
        leftover_freshness_hearers,
        note: "Drain shows pending hearer leftovers and retry arming — packaging doubles only; no customer outbound mail.",
      });
    });
  }

  private handle_read_tip(url: URL): Response {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    if (!situation_id) {
      return new Response("Read tip needs situation_id.", { status: 400 });
    }
    const tip =
      this.doors.situation_store_double.read_tip_snapshot_for_situation(
        situation_id,
      );
    return Response.json({ tip });
  }

  private handle_read_person_file_hold(url: URL): Response {
    const situation_id = url.searchParams.get("situation_id") ?? "";
    const person_id = url.searchParams.get("person_id") ?? "";
    if (!situation_id || !person_id) {
      return new Response(
        "Read person-file hold needs situation_id and person_id.",
        { status: 400 },
      );
    }
    const version_held =
      this.doors.person_file_double.version_held_for_situation(
        person_id,
        situation_id,
      );
    return Response.json({
      person_id,
      situation_id,
      version_held,
      note: "person_file_double — Spec-shaped packaging double, not a finished person-file Durable Object",
    });
  }
}
