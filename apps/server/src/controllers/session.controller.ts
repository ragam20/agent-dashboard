import type { RequestHandler } from "express";
import { z } from "zod";
import { successResponse } from "../responses/api.response.ts";
import type { SessionService } from "../services/session.service.ts";
import { sessionQuery, timelineQuery, turnsQuery } from "../types/session.dto.ts";
import type { SessionManagementService } from "../services/session-management.service.ts";
import { excludedQuery, reimportBody, deletion } from "../types/session-management.dto.ts";
export class SessionController {
  private readonly management: SessionManagementService;
  preview: RequestHandler = (req, res) => {
    res.json(successResponse(this.management.preview(z.uuid().parse(req.params.id))));
  };
  excluded: RequestHandler = (req, res) => {
    res.json(successResponse(this.management.excluded(excludedQuery.parse(req.query))));
  };
  delete: RequestHandler = async (req, res) => {
    res.json(
      successResponse(
        await this.management.delete(
          z.uuid().parse(req.params.id),
          deletion.parse(req.body).revision,
        ),
      ),
    );
  };
  reimport: RequestHandler = async (req, res) => {
    res.json(successResponse(await this.management.reimport(reimportBody.parse(req.body))));
  };

  private readonly service: SessionService;
  constructor(service: SessionService, management: SessionManagementService) {
    this.management = management;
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
