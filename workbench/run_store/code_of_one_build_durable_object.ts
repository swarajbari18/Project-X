import type {
  DevLogCodeRecordPart,
  DevLogPlaceRow,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * DL38, :776, :792: the code record of one build in SQLite, named by build id. The dev log
 * service owns and exports this class; it is a binding-only door, and every row is
 * first-write-wins: a second write of one row changes nothing.
 *
 * The four tables are the law's rows:
 * - `file_texts`, keyed (build, file), the file being the same relative path a place's file uses;
 * - `functions`, keyed (build, file, function name, class name, start line), holding the line
 *   where each ends;
 * - `places`, keyed (build, place_number);
 * - `startup_values`, keyed (build, file, name).
 *
 * A text (a file text, a start-up value) may arrive in pieces, each delivery within 2 MiB
 * (DL15). A piece is staged in `code_record_pieces`; when every piece of one row is there, the
 * row is joined and written once, and the pieces are removed. No piece of a complete row stays.
 *
 * There is no delete: a build's record lives as long as the build.
 */

type SqlStorageLike = DurableObjectState["storage"]["sql"];

type PieceKey = {
  build: string;
  file: string;
  row_kind: string;
  row_name: string;
};

const SCHEMA_STATEMENTS = [
  "CREATE TABLE IF NOT EXISTS file_texts (build TEXT NOT NULL, file TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (build, file))",
  "CREATE TABLE IF NOT EXISTS functions (build TEXT NOT NULL, file TEXT NOT NULL, function_name TEXT NOT NULL, class_name TEXT NOT NULL, start_line INTEGER NOT NULL, end_line INTEGER NOT NULL, PRIMARY KEY (build, file, function_name, class_name, start_line))",
  "CREATE TABLE IF NOT EXISTS places (build TEXT NOT NULL, place_number INTEGER NOT NULL, file TEXT NOT NULL, line INTEGER NOT NULL, function_name TEXT NOT NULL, class_name TEXT NOT NULL, name TEXT NOT NULL, kind_word TEXT NOT NULL, source_text_of_the_test TEXT NOT NULL, written_types TEXT NOT NULL, written_inside TEXT NOT NULL, asks_an_ai_model INTEGER NOT NULL, PRIMARY KEY (build, place_number))",
  "CREATE TABLE IF NOT EXISTS startup_values (build TEXT NOT NULL, file TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (build, file, name))",
  "CREATE TABLE IF NOT EXISTS code_record_pieces (build TEXT NOT NULL, file TEXT NOT NULL, row_kind TEXT NOT NULL, row_name TEXT NOT NULL, piece INTEGER NOT NULL, pieces INTEGER NOT NULL, text TEXT NOT NULL, PRIMARY KEY (build, file, row_kind, row_name, piece))",
];

export class CodeOfOneBuildDurableObject {
  private schema_is_ready = false;

  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const sql = this.state.storage.sql;
    this.ensure_schema(sql);

    if (request.method === "POST" && url.pathname.endsWith("/keep_the_code_record_of_one_build")) {
      const body = (await request.json()) as { build?: string; part?: DevLogCodeRecordPart };
      const build = String(this.state.id.name || body.build || "");
      if (!build) {
        return new Response(
          "the code record needs a build id: the object name is the build id",
          { status: 400 },
        );
      }
      if (body.part) {
        this.write_one_part(sql, build, body.part);
      }
      return Response.json({ kept: this.whether_the_record_is_kept(sql, build) });
    }

    if (request.method === "POST" && url.pathname.endsWith("/read_the_code_record_of_one_build")) {
      const body = (await request.json().catch(() => ({}))) as { build?: string };
      const build = String(this.state.id.name || body.build || "");
      return Response.json(this.read_the_record(sql, build));
    }

    return new Response("code record route not found", { status: 404 });
  }

  private ensure_schema(sql: SqlStorageLike): void {
    if (this.schema_is_ready) {
      return;
    }
    for (const statement of SCHEMA_STATEMENTS) {
      sql.exec(statement);
    }
    this.schema_is_ready = true;
  }

  /** One delivery's part: its pieces are staged, and every row that is now whole is written once. */
  private write_one_part(sql: SqlStorageLike, build: string, part: DevLogCodeRecordPart): void {
    const file = String(part.file ?? "");
    this.state.storage.transactionSync(() => {
      if (part.file_text_pieces > 0) {
        this.stage_a_piece(
          sql,
          { build, file, row_kind: "file_text", row_name: "" },
          part.file_text_piece,
          part.file_text_pieces,
          part.file_text,
          (whole_text) => {
            sql.exec(
              "INSERT OR IGNORE INTO file_texts (build, file, text) VALUES (?, ?, ?)",
              build,
              file,
              whole_text,
            );
          },
        );
      }
      for (const value of part.startup_values ?? []) {
        this.stage_a_piece(
          sql,
          { build, file, row_kind: "startup_value", row_name: value.name },
          value.piece,
          value.pieces,
          value.text,
          (whole_text) => {
            sql.exec(
              "INSERT OR IGNORE INTO startup_values (build, file, name, text) VALUES (?, ?, ?, ?)",
              build,
              file,
              value.name,
              whole_text,
            );
          },
        );
      }
      for (const row of part.functions ?? []) {
        sql.exec(
          "INSERT OR IGNORE INTO functions (build, file, function_name, class_name, start_line, end_line) VALUES (?, ?, ?, ?, ?, ?)",
          build,
          row.file,
          row.function_name,
          row.class_name,
          row.start_line,
          row.end_line,
        );
      }
      for (const place of part.places ?? []) {
        sql.exec(
          "INSERT OR IGNORE INTO places (build, place_number, file, line, function_name, class_name, name, kind_word, source_text_of_the_test, written_types, written_inside, asks_an_ai_model) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          build,
          place.place_number,
          place.file,
          place.line,
          place.function_name,
          place.class_name,
          place.name,
          place.kind_word,
          place.source_text_of_the_test,
          place.written_types,
          place.written_inside,
          place.asks_an_ai_model ? 1 : 0,
        );
      }
    });
  }

  private stage_a_piece(
    sql: SqlStorageLike,
    key: PieceKey,
    piece: number,
    pieces: number,
    text: string,
    write_the_whole_row: (whole_text: string) => void,
  ): void {
    sql.exec(
      "INSERT OR IGNORE INTO code_record_pieces (build, file, row_kind, row_name, piece, pieces, text) VALUES (?, ?, ?, ?, ?, ?, ?)",
      key.build,
      key.file,
      key.row_kind,
      key.row_name,
      piece,
      pieces,
      text,
    );
    const held = sql
      .exec(
        "SELECT count(*) AS held FROM code_record_pieces WHERE build = ? AND file = ? AND row_kind = ? AND row_name = ?",
        key.build,
        key.file,
        key.row_kind,
        key.row_name,
      )
      .toArray() as Array<{ held: number }>;
    if (Number(held[0]?.held ?? 0) < pieces) {
      return;
    }
    const staged = sql
      .exec(
        "SELECT text FROM code_record_pieces WHERE build = ? AND file = ? AND row_kind = ? AND row_name = ? ORDER BY piece",
        key.build,
        key.file,
        key.row_kind,
        key.row_name,
      )
      .toArray() as Array<{ text: string }>;
    write_the_whole_row(staged.map((row) => row.text).join(""));
    sql.exec(
      "DELETE FROM code_record_pieces WHERE build = ? AND file = ? AND row_kind = ? AND row_name = ?",
      key.build,
      key.file,
      key.row_kind,
      key.row_name,
    );
  }

  /**
   * Whether the record of this build is complete: every file named by the stored places has its
   * file text row, and a build with no places has at least one file text. A record left
   * incomplete by a given-up delivery is therefore not counted as kept, and is asked for again.
   */
  private whether_the_record_is_kept(sql: SqlStorageLike, build: string): boolean {
    const file_texts = new Set(
      (sql.exec("SELECT file FROM file_texts WHERE build = ?", build).toArray() as Array<{
        file: string;
      }>).map((row) => row.file),
    );
    const files_of_places = new Set(
      (sql.exec("SELECT file FROM places WHERE build = ?", build).toArray() as Array<{
        file: string;
      }>).map((row) => row.file),
    );
    if (files_of_places.size === 0) {
      return file_texts.size > 0;
    }
    return [...files_of_places].every((file) => file_texts.has(file));
  }

  private read_the_record(
    sql: SqlStorageLike,
    build: string,
  ): {
    file_texts: Array<{ file: string; text: string }>;
    functions: Array<{
      file: string;
      function_name: string;
      class_name: string;
      start_line: number;
      end_line: number;
    }>;
    places: DevLogPlaceRow[];
    startup_values: Array<{ file: string; name: string; text: string }>;
  } {
    return {
      file_texts: sql
        .exec("SELECT file, text FROM file_texts WHERE build = ? ORDER BY file", build)
        .toArray() as Array<{ file: string; text: string }>,
      functions: sql
        .exec(
          "SELECT file, function_name, class_name, start_line, end_line FROM functions WHERE build = ? ORDER BY file, start_line",
          build,
        )
        .toArray() as Array<{
        file: string;
        function_name: string;
        class_name: string;
        start_line: number;
        end_line: number;
      }>,
      places: sql
        .exec(
          "SELECT place_number, file, line, function_name, class_name, name, kind_word, source_text_of_the_test, written_types, written_inside, asks_an_ai_model FROM places WHERE build = ? ORDER BY place_number",
          build,
        )
        .toArray() as unknown as DevLogPlaceRow[],
      startup_values: sql
        .exec("SELECT file, name, text FROM startup_values WHERE build = ? ORDER BY file, name", build)
        .toArray() as Array<{ file: string; name: string; text: string }>,
    };
  }
}

export default CodeOfOneBuildDurableObject;
