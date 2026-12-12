import type { RequestHandler } from "express";
import { z } from "zod";
import { successResponse } from "../responses/api.response.ts";
import type { SessionService } from "../services/session.service.ts";
import { sessionQuery, timelineQuery, turnsQuery } from "../types/session.dto.ts";
export class SessionController {
  private readonly service: SessionService;
  constructor(service: SessionService) {
    this.service = service;
  }
  list: RequestHandler = (req, res) => {
    res.json(successResponse(this.service.list(sessionQuery.parse(req.query))));
  };
  detail: RequestHandler = (req, res) => {
    res.json(successResponse(this.service.detail(z.uuid().parse(req.params.id))));
  };
  timeline: RequestHandler = (req, res) => {
    res.json(
      successResponse(
        this.service.timeline(z.uuid().parse(req.params.id), timelineQuery.parse(req.query)),
      ),
    );
  };
  turns: RequestHandler = (req, res) => {
    res.json(
      successResponse(
        this.service.turns(z.uuid().parse(req.params.id), turnsQuery.parse(req.query)),
      ),
    );
  };
}
