import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { RequestHandler } from "express";
import type { ExportService } from "../services/export.service.ts";
import { exportQuery } from "../types/export.dto.ts";

export class ExportController {
  private readonly service: ExportService;

  constructor(service: ExportService) {
    this.service = service;
  }

  csv: RequestHandler = async (req, res) => {
    const query = exportQuery.parse(req.query);
    const headers = {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="agent-dashboard-${query.dataset}.csv"`,
      "Cache-Control": "no-store",
    };
    const { dataset } = query;
    if (dataset !== "activity") {
      const csv = this.service.csv({ ...query, dataset });
      res.set(headers).send(csv);
      return;
    }
    if (req.method === "HEAD") {
      res.set(headers).end();
      return;
    }

    const abort = new AbortController();
    const cancel = () => abort.abort();
    res.once("close", cancel);
    const rows = this.service.activity(query, abort.signal);
    try {
      // Wait for the first batch so errors opening or reading the snapshot can still return JSON.
      const header = await rows.next();
      res.set(headers).write(header.value);
      await pipeline(Readable.from(rows), res, { signal: abort.signal });
    } catch (error) {
      if (!res.destroyed) throw error;
    } finally {
      res.off("close", cancel);
      abort.abort();
      await rows.return(undefined);
    }
  };
}
